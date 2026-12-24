import type { RsvpAction } from '@racketpal/shared'
import { and, asc, eq, sql } from 'drizzle-orm'
import { db, notifications, sessionParticipants, sessions, users } from '../db/index.js'
import { AppError } from '../utils/errors.js'
import { type DbTx, recalculateSessionPricingTx } from './pricing.service.js'

export interface PromotedParticipantInfo {
  id: string
  userId: string | null
  displayName: string
}

export async function lockSessionRowTx(tx: DbTx, sessionId: string) {
  const [session] = await tx
    .select()
    .from(sessions)
    .where(eq(sessions.id, sessionId))
    .for('update')
    .limit(1)

  if (!session) {
    throw new AppError(404, 'NOT_FOUND', 'Session not found')
  }

  return session
}

export async function compactWaitlistTx(tx: DbTx, sessionId: string) {
  const waiting = await tx
    .select({
      id: sessionParticipants.id,
      waitlistPosition: sessionParticipants.waitlistPosition,
    })
    .from(sessionParticipants)
    .where(
      and(
        eq(sessionParticipants.sessionId, sessionId),
        eq(sessionParticipants.rsvpStatus, 'waitlist'),
      ),
    )
    .orderBy(asc(sessionParticipants.waitlistPosition), asc(sessionParticipants.joinedAt))

  const now = new Date()
  for (let i = 0; i < waiting.length; i++) {
    const row = waiting[i]!
    const targetPos = i + 1
    if (row.waitlistPosition !== targetPos) {
      await tx
        .update(sessionParticipants)
        .set({ waitlistPosition: targetPos, updatedAt: now })
        .where(eq(sessionParticipants.id, row.id))
    }
  }

  return waiting.length
}

export async function promoteFromWaitlistTx(
  tx: DbTx,
  sessionId: string,
  slotsToPromote: number,
): Promise<PromotedParticipantInfo[]> {
  if (slotsToPromote <= 0) return []

  const candidates = await tx
    .select({
      id: sessionParticipants.id,
      userId: sessionParticipants.userId,
      guestName: sessionParticipants.guestName,
      userName: users.name,
    })
    .from(sessionParticipants)
    .leftJoin(users, eq(users.id, sessionParticipants.userId))
    .where(
      and(
        eq(sessionParticipants.sessionId, sessionId),
        eq(sessionParticipants.rsvpStatus, 'waitlist'),
      ),
    )
    .orderBy(asc(sessionParticipants.waitlistPosition), asc(sessionParticipants.joinedAt))
    .limit(slotsToPromote)

  const now = new Date()
  const promoted: PromotedParticipantInfo[] = []

  for (const row of candidates) {
    await tx
      .update(sessionParticipants)
      .set({
        rsvpStatus: 'going',
        waitlistPosition: null,
        promotedAt: now,
        updatedAt: now,
      })
      .where(eq(sessionParticipants.id, row.id))

    promoted.push({
      id: row.id,
      userId: row.userId,
      displayName: row.userName || row.guestName || 'Player',
    })
  }

  if (promoted.length > 0) {
    await compactWaitlistTx(tx, sessionId)
  }

  return promoted
}

export async function syncSessionCapacityStatusTx(
  tx: DbTx,
  sessionId: string,
  maxPlayers: number,
  currentStatus: typeof sessions.$inferSelect.status,
) {
  const counts = await tx
    .select({
      rsvpStatus: sessionParticipants.rsvpStatus,
      total: sql<number>`count(*)::int`,
    })
    .from(sessionParticipants)
    .where(eq(sessionParticipants.sessionId, sessionId))
    .groupBy(sessionParticipants.rsvpStatus)

  const goingCount = counts.find((c) => c.rsvpStatus === 'going')?.total ?? 0
  const waitlistCount = counts.find((c) => c.rsvpStatus === 'waitlist')?.total ?? 0

  let nextStatus = currentStatus
  if (currentStatus === 'open' || currentStatus === 'full') {
    nextStatus = goingCount >= maxPlayers ? 'full' : 'open'
    if (nextStatus !== currentStatus) {
      await tx
        .update(sessions)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(sessions.id, sessionId))
    }
  }

  return {
    status: nextStatus,
    goingCount,
    maxPlayers,
    waitlistCount,
  }
}

export async function dispatchWaitlistPromotedNotifications(
  session: { id: string; title: string; creatorId: string },
  promoted: PromotedParticipantInfo[],
  reason: 'dropout' | 'court_added' | 'capacity_expanded' | 'manual',
) {
  if (promoted.length === 0) return

  const rows: Array<typeof notifications.$inferInsert> = []

  for (const p of promoted) {
    if (p.userId) {
      const prefix =
        reason === 'court_added'
          ? 'A new court was added!'
          : reason === 'dropout'
            ? 'A spot opened up!'
            : "You're off the waitlist!"

      rows.push({
        userId: p.userId,
        type: 'waitlist_promoted',
        title: `You're in for ${session.title}`,
        body: `${prefix} Your RSVP has been automatically promoted from the waitlist to Going.`,
        actionUrl: `/sessions/${session.id}`,
        metadata: { sessionId: session.id, participantId: p.id, reason },
      })
    }
  }

  if (reason === 'dropout') {
    const names = promoted.map((p) => p.displayName).join(', ')
    rows.push({
      userId: session.creatorId,
      type: 'waitlist_promoted',
      title: `Waitlist promoted — ${session.title}`,
      body: `${names} moved automatically from the waitlist to Going.`,
      actionUrl: `/sessions/${session.id}`,
      metadata: { sessionId: session.id, promotedIds: promoted.map((p) => p.id) },
    })
  }

  if (rows.length > 0) {
    await db.insert(notifications).values(rows).catch((err) => {
      console.error('[racketpal-api] Failed to persist waitlist notifications:', err)
    })
  }
}

export async function submitRsvp(
  sessionId: string,
  userId: string,
  input: { action: RsvpAction },
) {
  const txResult = await db.transaction(async (tx) => {
    const session = await lockSessionRowTx(tx, sessionId)

    if (
      session.status === 'locked' ||
      session.status === 'completed' ||
      session.status === 'cancelled'
    ) {
      throw new AppError(
        409,
        'SESSION_LOCKED',
        `RSVPs are closed because this session is ${session.status}`,
      )
    }

    // Locate existing participant row for authenticated user
    const [existing] = await tx
      .select()
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.sessionId, sessionId),
          eq(sessionParticipants.userId, userId),
        ),
      )
      .limit(1)

    const [goingCountRow] = await tx
      .select({ total: sql<number>`count(*)::int` })
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.sessionId, sessionId),
          eq(sessionParticipants.rsvpStatus, 'going'),
        ),
      )
    const currentGoingCount = goingCountRow?.total ?? 0

    let targetRsvp: typeof sessionParticipants.$inferSelect.rsvpStatus = input.action
    let targetWaitlistPos: number | null = null
    let promoted: PromotedParticipantInfo[] = []
    let nextPaymentStatus = existing?.paymentStatus ?? 'unpaid'
    const wasAlreadyWaitlisted = existing?.rsvpStatus === 'waitlist'

    if (input.action === 'going') {
      if (existing?.rsvpStatus === 'going') {
        targetRsvp = 'going'
        targetWaitlistPos = null
      } else if (existing?.rsvpStatus === 'waitlist') {
        if (currentGoingCount < session.maxPlayers) {
          targetRsvp = 'going'
          targetWaitlistPos = null
        } else {
          targetRsvp = 'waitlist'
          targetWaitlistPos = existing.waitlistPosition
        }
      } else if (currentGoingCount < session.maxPlayers) {
        targetRsvp = 'going'
        targetWaitlistPos = null
        if (existing?.paymentStatus === 'refund_due') {
          nextPaymentStatus = 'paid'
        }
      } else {
        const [waitlistStats] = await tx
          .select({
            total: sql<number>`count(*)::int`,
            maxPos: sql<number>`coalesce(max(${sessionParticipants.waitlistPosition}), 0)::int`,
          })
          .from(sessionParticipants)
          .where(
            and(
              eq(sessionParticipants.sessionId, sessionId),
              eq(sessionParticipants.rsvpStatus, 'waitlist'),
            ),
          )

        const currentWaitlistCount = waitlistStats?.total ?? 0
        if (
          session.maxWaitlistPlayers !== null &&
          session.maxWaitlistPlayers !== undefined &&
          currentWaitlistCount >= session.maxWaitlistPlayers
        ) {
          throw new AppError(
            409,
            'WAITLIST_FULL',
            session.maxWaitlistPlayers === 0
              ? 'This session is full and has no waitlist spots available'
              : `Waitlist is full (${currentWaitlistCount}/${session.maxWaitlistPlayers})`,
          )
        }

        targetRsvp = 'waitlist'
        targetWaitlistPos = (waitlistStats?.maxPos ?? 0) + 1
      }
    } else {
      // Switching to 'maybe' or 'declined'
      if (existing?.rsvpStatus === 'going') {
        if (existing.paymentStatus === 'paid') {
          nextPaymentStatus = 'refund_due'
        } else if (existing.paymentStatus === 'pending_approval') {
          nextPaymentStatus = 'unpaid'
        }
      }
    }

    const now = new Date()
    let participant: typeof sessionParticipants.$inferSelect

    if (existing) {
      const wasGoing = existing.rsvpStatus === 'going'
      const wasWaitlist = existing.rsvpStatus === 'waitlist'

      const [updated] = await tx
        .update(sessionParticipants)
        .set({
          rsvpStatus: targetRsvp,
          waitlistPosition: targetWaitlistPos,
          paymentStatus: nextPaymentStatus,
          updatedAt: now,
        })
        .where(eq(sessionParticipants.id, existing.id))
        .returning()

      participant = updated!

      if (wasGoing && targetRsvp !== 'going') {
        promoted = await promoteFromWaitlistTx(tx, sessionId, 1)
      } else if (wasWaitlist && targetRsvp !== 'waitlist') {
        await compactWaitlistTx(tx, sessionId)
      }
    } else {
      const [inserted] = await tx
        .insert(sessionParticipants)
        .values({
          sessionId,
          userId,
          guestName: null,
          guestPhone: null,
          guestToken: null,
          rsvpStatus: targetRsvp,
          waitlistPosition: targetWaitlistPos,
          paymentStatus: 'unpaid',
        })
        .returning()

      participant = inserted!
    }

    await recalculateSessionPricingTx(tx, sessionId)

    const [freshParticipant] = await tx
      .select()
      .from(sessionParticipants)
      .where(eq(sessionParticipants.id, participant.id))
      .limit(1)

    const sessionSummary = await syncSessionCapacityStatusTx(
      tx,
      sessionId,
      session.maxPlayers,
      session.status,
    )

    return {
      session: { id: session.id, title: session.title, creatorId: session.creatorId },
      participant: freshParticipant ?? participant,
      wasAlreadyWaitlisted,
      sessionSummary,
      promotedParticipants: promoted,
    }
  })

  // Post-commit notifications
  if (txResult.promotedParticipants.length > 0) {
    await dispatchWaitlistPromotedNotifications(
      txResult.session,
      txResult.promotedParticipants,
      'dropout',
    )
  } else if (
    !txResult.wasAlreadyWaitlisted &&
    txResult.participant.rsvpStatus === 'waitlist' &&
    txResult.participant.userId
  ) {
    await db
      .insert(notifications)
      .values({
        userId: txResult.participant.userId,
        type: 'waitlist_joined',
        title: `Waitlist #${txResult.participant.waitlistPosition} — ${txResult.session.title}`,
        body: `This session is full right now. You are #${txResult.participant.waitlistPosition} on the waitlist and will be promoted automatically if a spot opens.`,
        actionUrl: `/sessions/${txResult.session.id}`,
        metadata: {
          sessionId: txResult.session.id,
          waitlistPosition: txResult.participant.waitlistPosition,
        },
      })
      .catch(() => undefined)
  }

  return {
    participant: txResult.participant,
    sessionSummary: txResult.sessionSummary,
    promotedParticipantId: txResult.promotedParticipants[0]?.id ?? null,
    promotedParticipants: txResult.promotedParticipants,
  }
}

export async function addGuestParticipant(
  sessionId: string,
  input: { guestName: string; guestPhone?: string },
) {
  return db.transaction(async (tx) => {
    const session = await lockSessionRowTx(tx, sessionId)

    if (
      session.status === 'locked' ||
      session.status === 'completed' ||
      session.status === 'cancelled'
    ) {
      throw new AppError(
        409,
        'SESSION_LOCKED',
        `Cannot add guests because this session is ${session.status}`,
      )
    }

    const [goingCountRow] = await tx
      .select({ total: sql<number>`count(*)::int` })
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.sessionId, sessionId),
          eq(sessionParticipants.rsvpStatus, 'going'),
        ),
      )
    const currentGoingCount = goingCountRow?.total ?? 0

    let targetRsvp: 'going' | 'waitlist' = 'going'
    let targetWaitlistPos: number | null = null

    if (currentGoingCount >= session.maxPlayers) {
      const [waitlistStats] = await tx
        .select({
          total: sql<number>`count(*)::int`,
          maxPos: sql<number>`coalesce(max(${sessionParticipants.waitlistPosition}), 0)::int`,
        })
        .from(sessionParticipants)
        .where(
          and(
            eq(sessionParticipants.sessionId, sessionId),
            eq(sessionParticipants.rsvpStatus, 'waitlist'),
          ),
        )

      const currentWaitlistCount = waitlistStats?.total ?? 0
      if (
        session.maxWaitlistPlayers !== null &&
        session.maxWaitlistPlayers !== undefined &&
        currentWaitlistCount >= session.maxWaitlistPlayers
      ) {
        throw new AppError(
          409,
          'WAITLIST_FULL',
          session.maxWaitlistPlayers === 0
            ? 'This session is full and has no waitlist spots available'
            : `Waitlist is full (${currentWaitlistCount}/${session.maxWaitlistPlayers})`,
        )
      }

      targetRsvp = 'waitlist'
      targetWaitlistPos = (waitlistStats?.maxPos ?? 0) + 1
    }

    const [inserted] = await tx
      .insert(sessionParticipants)
      .values({
        sessionId,
        userId: null,
        guestName: input.guestName,
        guestPhone: input.guestPhone ?? null,
        guestToken: null,
        rsvpStatus: targetRsvp,
        waitlistPosition: targetWaitlistPos,
        paymentStatus: 'unpaid',
      })
      .returning()

    await recalculateSessionPricingTx(tx, sessionId)

    const [freshParticipant] = await tx
      .select()
      .from(sessionParticipants)
      .where(eq(sessionParticipants.id, inserted!.id))
      .limit(1)

    const sessionSummary = await syncSessionCapacityStatusTx(
      tx,
      sessionId,
      session.maxPlayers,
      session.status,
    )

    return {
      participant: freshParticipant ?? inserted!,
      sessionSummary,
    }
  })
}

export async function promoteWaitlistedParticipant(
  sessionId: string,
  participantId: string,
  expandIfFull = true,
) {
  const txResult = await db.transaction(async (tx) => {
    const session = await lockSessionRowTx(tx, sessionId)

    if (
      session.status === 'locked' ||
      session.status === 'completed' ||
      session.status === 'cancelled'
    ) {
      throw new AppError(
        409,
        'SESSION_LOCKED',
        `Cannot promote waitlisted players because this session is ${session.status}`,
      )
    }

    const [target] = await tx
      .select({
        id: sessionParticipants.id,
        userId: sessionParticipants.userId,
        guestName: sessionParticipants.guestName,
        rsvpStatus: sessionParticipants.rsvpStatus,
        userName: users.name,
      })
      .from(sessionParticipants)
      .leftJoin(users, eq(users.id, sessionParticipants.userId))
      .where(
        and(
          eq(sessionParticipants.id, participantId),
          eq(sessionParticipants.sessionId, sessionId),
        ),
      )
      .limit(1)

    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'Participant not found')
    }
    if (target.rsvpStatus !== 'waitlist') {
      throw new AppError(409, 'CONFLICT', 'Participant is not on the waitlist')
    }

    const [goingCountRow] = await tx
      .select({ total: sql<number>`count(*)::int` })
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.sessionId, sessionId),
          eq(sessionParticipants.rsvpStatus, 'going'),
        ),
      )
    const currentGoingCount = goingCountRow?.total ?? 0
    let nextMaxPlayers = session.maxPlayers

    if (currentGoingCount >= session.maxPlayers) {
      if (!expandIfFull) {
        throw new AppError(
          409,
          'CONFLICT',
          'Session is already at max players. Pass expandIfFull=true or add a court first.',
        )
      }
      nextMaxPlayers = currentGoingCount + 1
      await tx
        .update(sessions)
        .set({ maxPlayers: nextMaxPlayers, updatedAt: new Date() })
        .where(eq(sessions.id, sessionId))
    }

    const now = new Date()
    const [updated] = await tx
      .update(sessionParticipants)
      .set({
        rsvpStatus: 'going',
        waitlistPosition: null,
        promotedAt: now,
        updatedAt: now,
      })
      .where(eq(sessionParticipants.id, participantId))
      .returning()

    await compactWaitlistTx(tx, sessionId)
    await recalculateSessionPricingTx(tx, sessionId)
    const sessionSummary = await syncSessionCapacityStatusTx(
      tx,
      sessionId,
      nextMaxPlayers,
      session.status,
    )

    const promotedInfo: PromotedParticipantInfo = {
      id: target.id,
      userId: target.userId,
      displayName: target.userName || target.guestName || 'Player',
    }

    return {
      session: { id: session.id, title: session.title, creatorId: session.creatorId },
      participant: updated!,
      promotedInfo,
      sessionSummary,
    }
  })

  await dispatchWaitlistPromotedNotifications(txResult.session, [txResult.promotedInfo], 'manual')

  return {
    participant: txResult.participant,
    sessionSummary: txResult.sessionSummary,
  }
}

export async function removeParticipant(sessionId: string, participantId: string) {
  const txResult = await db.transaction(async (tx) => {
    const session = await lockSessionRowTx(tx, sessionId)

    if (session.status === 'completed' || session.status === 'cancelled') {
      throw new AppError(
        409,
        'SESSION_LOCKED',
        `Cannot remove participants because this session is ${session.status}`,
      )
    }

    const [target] = await tx
      .select()
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.id, participantId),
          eq(sessionParticipants.sessionId, sessionId),
        ),
      )
      .limit(1)

    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'Participant not found')
    }

    await tx.delete(sessionParticipants).where(eq(sessionParticipants.id, participantId))

    let promoted: PromotedParticipantInfo[] = []
    if (target.rsvpStatus === 'going') {
      promoted = await promoteFromWaitlistTx(tx, sessionId, 1)
    } else if (target.rsvpStatus === 'waitlist') {
      await compactWaitlistTx(tx, sessionId)
    }

    await recalculateSessionPricingTx(tx, sessionId)
    const sessionSummary = await syncSessionCapacityStatusTx(
      tx,
      sessionId,
      session.maxPlayers,
      session.status,
    )

    return {
      session: { id: session.id, title: session.title, creatorId: session.creatorId },
      removedId: participantId,
      promotedParticipants: promoted,
      sessionSummary,
    }
  })

  if (txResult.promotedParticipants.length > 0) {
    await dispatchWaitlistPromotedNotifications(
      txResult.session,
      txResult.promotedParticipants,
      'dropout',
    )
  }

  return {
    removedId: txResult.removedId,
    promotedParticipants: txResult.promotedParticipants,
    sessionSummary: txResult.sessionSummary,
  }
}

export async function updateParticipantPaymentStatus(
  sessionId: string,
  participantId: string,
  status: 'paid' | 'pending' | 'unpaid',
) {
  const normalizedStatus = status === 'paid' ? 'paid' : 'unpaid'

  const [updated] = await db
    .update(sessionParticipants)
    .set({
      paymentStatus: normalizedStatus,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(sessionParticipants.id, participantId),
        eq(sessionParticipants.sessionId, sessionId),
      ),
    )
    .returning()

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Participant not found')
  }

  return { participant: updated }
}
