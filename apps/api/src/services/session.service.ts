import type { CourtSurface, PricingMode, SessionStatus } from '@racketpal/shared'
import { and, asc, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm'
import {
  db,
  groupMembers,
  groups,
  notifications,
  sessionCourts,
  sessionParticipants,
  sessions,
  users,
} from '../db/index.js'
import { isGlobalAdmin, type ParticipantActor } from '../middleware/auth.js'
import { AppError } from '../utils/errors.js'
import { generateInviteCode } from '../utils/jwt.js'
import { recalculateSessionPricingTx } from './pricing.service.js'
import {
  dispatchWaitlistPromotedNotifications,
  lockSessionRowTx,
  promoteFromWaitlistTx,
  syncSessionCapacityStatusTx,
  type PromotedParticipantInfo,
} from './rsvp.service.js'

export interface SessionCourtInput {
  courtId?: string | null
  courtName: string
  courtNumber?: string | null
  surfaceType: CourtSurface
  address?: string | null
  mapsUrl?: string | null
  startTime?: string
  endTime?: string
  courtCostMinor: number
  addedPlayerSlots: number
}

export async function listUserSessions(
  userId: string,
  filters: { status?: SessionStatus; groupId?: string } = {},
) {
  const admin = await isGlobalAdmin(userId)

  const conditions: SQL[] = []
  if (!admin) {
    const participated = await db
      .select({ sessionId: sessionParticipants.sessionId })
      .from(sessionParticipants)
      .where(eq(sessionParticipants.userId, userId))

    const memberGroups = await db
      .select({ groupId: groupMembers.groupId })
      .from(groupMembers)
      .where(eq(groupMembers.userId, userId))

    const participatedIds = participated.map((p) => p.sessionId)
    const memberGroupIds = memberGroups.map((g) => g.groupId)

    const visibilityOr: SQL[] = [
      inArray(sessions.status, ['open', 'full']),
      eq(sessions.creatorId, userId),
    ]
    if (participatedIds.length > 0) {
      visibilityOr.push(inArray(sessions.id, participatedIds))
    }
    if (memberGroupIds.length > 0) {
      visibilityOr.push(inArray(sessions.groupId, memberGroupIds))
    }
    conditions.push(or(...visibilityOr)!)
  }

  if (filters.status) conditions.push(eq(sessions.status, filters.status))
  if (filters.groupId) conditions.push(eq(sessions.groupId, filters.groupId))

  const rows = await db
    .select()
    .from(sessions)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(sessions.sessionDate), asc(sessions.startTime))
    .limit(50)

  if (rows.length === 0) {
    return { sessions: [] }
  }

  const sessionIds = rows.map((r) => r.id)
  const participantCounts = await db
    .select({
      sessionId: sessionParticipants.sessionId,
      rsvpStatus: sessionParticipants.rsvpStatus,
      total: sql<number>`count(*)::int`,
    })
    .from(sessionParticipants)
    .where(inArray(sessionParticipants.sessionId, sessionIds))
    .groupBy(sessionParticipants.sessionId, sessionParticipants.rsvpStatus)

  const courtCounts = await db
    .select({
      sessionId: sessionCourts.sessionId,
      total: sql<number>`count(*)::int`,
    })
    .from(sessionCourts)
    .where(inArray(sessionCourts.sessionId, sessionIds))
    .groupBy(sessionCourts.sessionId)

  const myParticipations = await db
    .select({
      sessionId: sessionParticipants.sessionId,
      rsvpStatus: sessionParticipants.rsvpStatus,
      waitlistPosition: sessionParticipants.waitlistPosition,
    })
    .from(sessionParticipants)
    .where(
      and(
        eq(sessionParticipants.userId, userId),
        inArray(sessionParticipants.sessionId, sessionIds),
      ),
    )

  const courtCountMap = new Map(courtCounts.map((c) => [c.sessionId, c.total]))
  const myParticipationMap = new Map(myParticipations.map((p) => [p.sessionId, p]))

  return {
    sessions: rows.map((s) => {
      const goingCount =
        participantCounts.find((p) => p.sessionId === s.id && p.rsvpStatus === 'going')?.total ?? 0
      const waitlistCount =
        participantCounts.find((p) => p.sessionId === s.id && p.rsvpStatus === 'waitlist')
          ?.total ?? 0
      const myPart = myParticipationMap.get(s.id)
      return {
        ...s,
        goingCount,
        waitlistCount,
        courtsCount: courtCountMap.get(s.id) ?? 0,
        myRsvpStatus: myPart?.rsvpStatus ?? null,
        myWaitlistPosition: myPart?.waitlistPosition ?? null,
      }
    }),
  }
}

export async function createSession(
  userId: string,
  input: {
    groupId?: string | null
    title: string
    sessionDate: string
    startTime: string
    endTime: string
    timezone: string
    venue: string
    courtDetails?: string | null
    notes?: string | null
    maxPlayers: number
    maxWaitlistPlayers?: number | null
    pricingMode: PricingMode
    baseFeeMinor: number
    totalCourtCostMinor: number
    shuttleCostMinor: number
    currency: string
    paymentUpi?: string | null
    paymentInstructions?: string | null
    courts?: SessionCourtInput[]
    creatorIsPlaying: boolean
  },
) {
  let groupDefaults: {
    defaultPaymentUpi: string | null
    defaultPaymentInstructions: string | null
  } | null = null

  if (input.groupId) {
    const [membership] = await db
      .select({ role: groupMembers.role })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, input.groupId), eq(groupMembers.userId, userId)))
      .limit(1)

    if (!membership || membership.role !== 'admin') {
      throw new AppError(403, 'FORBIDDEN', 'Only group admins can create sessions for this group')
    }

    const [groupRow] = await db
      .select({
        defaultPaymentUpi: groups.defaultPaymentUpi,
        defaultPaymentInstructions: groups.defaultPaymentInstructions,
      })
      .from(groups)
      .where(eq(groups.id, input.groupId))
      .limit(1)

    groupDefaults = groupRow ?? null
  }

  const [creator] = await db
    .select({
      defaultPaymentUpi: users.defaultPaymentUpi,
      defaultPaymentNote: users.defaultPaymentNote,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)

  const resolvedPaymentUpi =
    input.paymentUpi ?? groupDefaults?.defaultPaymentUpi ?? creator?.defaultPaymentUpi ?? null
  const resolvedPaymentInstructions =
    input.paymentInstructions ??
    groupDefaults?.defaultPaymentInstructions ??
    creator?.defaultPaymentNote ??
    null

  const attachedCourts = input.courts ?? []
  const computedCourtCostMinor =
    attachedCourts.length > 0
      ? attachedCourts.reduce((sum, c) => sum + c.courtCostMinor, 0)
      : input.totalCourtCostMinor

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(sessions)
      .values({
        groupId: input.groupId ?? null,
        creatorId: userId,
        title: input.title,
        sessionDate: input.sessionDate,
        startTime: input.startTime,
        endTime: input.endTime,
        timezone: input.timezone,
        venue: input.venue,
        courtDetails: input.courtDetails ?? null,
        notes: input.notes ?? null,
        maxPlayers: input.maxPlayers,
        maxWaitlistPlayers: input.maxWaitlistPlayers ?? null,
        inviteToken: generateInviteCode(12),
        pricingMode: input.pricingMode,
        baseFeeMinor: input.baseFeeMinor,
        totalCourtCostMinor: computedCourtCostMinor,
        shuttleCostMinor: input.shuttleCostMinor,
        currency: input.currency,
        paymentUpi: resolvedPaymentUpi,
        paymentInstructions: resolvedPaymentInstructions,
        status: 'open',
      })
      .returning()

    if (!created) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to create session')
    }

    let insertedCourts: Array<typeof sessionCourts.$inferSelect> = []
    if (attachedCourts.length > 0) {
      insertedCourts = await tx
        .insert(sessionCourts)
        .values(
          attachedCourts.map((c) => ({
            sessionId: created.id,
            courtId: c.courtId ?? null,
            courtName: c.courtName,
            courtNumber: c.courtNumber ?? null,
            surfaceType: c.surfaceType,
            address: c.address ?? null,
            mapsUrl: c.mapsUrl ?? null,
            startTime: c.startTime ?? input.startTime,
            endTime: c.endTime ?? input.endTime,
            courtCostMinor: c.courtCostMinor,
            addedPlayerSlots: c.addedPlayerSlots,
          })),
        )
        .returning()
    }

    if (input.creatorIsPlaying) {
      await tx.insert(sessionParticipants).values({
        sessionId: created.id,
        userId,
        rsvpStatus: 'going',
        paymentStatus: 'unpaid',
      })
      await recalculateSessionPricingTx(tx, created.id)
    }

    const summary = await syncSessionCapacityStatusTx(
      tx,
      created.id,
      created.maxPlayers,
      created.status,
    )

    return {
      session: { ...created, status: summary.status },
      courts: insertedCourts,
      sessionSummary: summary,
    }
  })
}

async function isUserSessionAdmin(
  userId: string,
  session: { creatorId: string; groupId: string | null },
) {
  if (session.creatorId === userId || (await isGlobalAdmin(userId))) return true
  if (!session.groupId) return false
  const [membership] = await db
    .select({ role: groupMembers.role })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, session.groupId), eq(groupMembers.userId, userId)))
    .limit(1)
  return membership?.role === 'admin'
}

export async function getSessionDetail(sessionId: string, actor?: ParticipantActor) {
  const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId)).limit(1)
  if (!session) {
    throw new AppError(404, 'NOT_FOUND', 'Session not found')
  }

  const [creator] = await db
    .select({ id: users.id, name: users.name, phone: users.phone })
    .from(users)
    .where(eq(users.id, session.creatorId))
    .limit(1)

  const bookedCourts = await db
    .select()
    .from(sessionCourts)
    .where(eq(sessionCourts.sessionId, sessionId))
    .orderBy(asc(sessionCourts.createdAt))

  const participantRows = await db
    .select({
      participant: sessionParticipants,
      userName: users.name,
      userEmail: users.email,
      userPhone: users.phone,
    })
    .from(sessionParticipants)
    .leftJoin(users, eq(users.id, sessionParticipants.userId))
    .where(eq(sessionParticipants.sessionId, sessionId))
    .orderBy(asc(sessionParticipants.waitlistPosition), asc(sessionParticipants.joinedAt))

  const isAdmin = actor?.type === 'user' && actor.userId
    ? await isUserSessionAdmin(actor.userId, session)
    : false

  const formattedParticipants = participantRows.map((row) => {
    const p = row.participant
    const isSelf =
      (actor?.type === 'user' && actor.userId && p.userId === actor.userId) ||
      (actor?.type === 'guest' && actor.participantId === p.id)

    return {
      id: p.id,
      sessionId: p.sessionId,
      userId: p.userId,
      displayName: row.userName || p.guestName || 'Guest Player',
      phone: isAdmin || isSelf ? row.userPhone || p.guestPhone || null : null,
      isGuest: !p.userId,
      rsvpStatus: p.rsvpStatus,
      waitlistPosition: p.waitlistPosition,
      joinedAt: p.joinedAt,
      promotedAt: p.promotedAt,
      customAmountMinor: p.customAmountMinor,
      adjustmentMinor: p.adjustmentMinor,
      adjustmentReason: p.adjustmentReason,
      computedAmountDueMinor: p.computedAmountDueMinor,
      paymentStatus: p.paymentStatus,
    }
  })

  const myParticipant =
    formattedParticipants.find((p) =>
      actor?.type === 'user' && actor.userId
        ? p.userId === actor.userId
        : actor?.type === 'guest' && actor.participantId
          ? p.id === actor.participantId
          : false,
    ) ?? null

  const going = formattedParticipants.filter((p) => p.rsvpStatus === 'going')
  const waitlist = formattedParticipants
    .filter((p) => p.rsvpStatus === 'waitlist')
    .sort((a, b) => (a.waitlistPosition ?? 999) - (b.waitlistPosition ?? 999))
  const maybe = formattedParticipants.filter((p) => p.rsvpStatus === 'maybe')
  const declined = formattedParticipants.filter((p) => p.rsvpStatus === 'declined')

  const paymentSummary = {
    collectedMinor: going
      .filter((p) => p.paymentStatus === 'paid')
      .reduce((sum, p) => sum + p.computedAmountDueMinor, 0),
    pendingMinor: going
      .filter((p) => p.paymentStatus === 'pending_approval')
      .reduce((sum, p) => sum + p.computedAmountDueMinor, 0),
    unpaidMinor: going
      .filter((p) => p.paymentStatus === 'unpaid' || p.paymentStatus === 'rejected')
      .reduce((sum, p) => sum + p.computedAmountDueMinor, 0),
    paidCount: going.filter((p) => p.paymentStatus === 'paid').length,
    pendingCount: going.filter((p) => p.paymentStatus === 'pending_approval').length,
    unpaidCount: going.filter(
      (p) => p.paymentStatus === 'unpaid' || p.paymentStatus === 'rejected',
    ).length,
  }

  const isAuthenticatedOrParticipant =
    isAdmin || Boolean(myParticipant) || actor?.type === 'user'

  const safeSession = isAuthenticatedOrParticipant
    ? session
    : {
        ...session,
        paymentUpi: null,
        paymentInstructions: null,
      }

  const safeCreator = creator
    ? {
        id: creator.id,
        name: creator.name,
        phone: isAdmin || Boolean(myParticipant) ? creator.phone : null,
      }
    : { id: session.creatorId, name: 'Organizer', phone: null }

  return {
    session: safeSession,
    creator: safeCreator,
    courts: bookedCourts,
    going,
    waitlist,
    maybe,
    declined,
    myParticipant,
    isAdmin,
    paymentSummary,
    sessionSummary: {
      status: session.status,
      goingCount: going.length,
      maxPlayers: session.maxPlayers,
      waitlistCount: waitlist.length,
      maxWaitlistPlayers: session.maxWaitlistPlayers,
      totalCourtCostMinor: session.totalCourtCostMinor,
    },
  }
}

export async function updateSession(
  sessionId: string,
  input: {
    title?: string
    sessionDate?: string
    startTime?: string
    endTime?: string
    timezone?: string
    venue?: string
    courtDetails?: string | null
    notes?: string | null
    maxPlayers?: number
    maxWaitlistPlayers?: number | null
    pricingMode?: PricingMode
    baseFeeMinor?: number
    totalCourtCostMinor?: number
    shuttleCostMinor?: number
    currency?: string
    paymentUpi?: string | null
    paymentInstructions?: string | null
    status?: SessionStatus
  },
) {
  const txResult = await db.transaction(async (tx) => {
    const existing = await lockSessionRowTx(tx, sessionId)

    const nextMaxPlayers = input.maxPlayers ?? existing.maxPlayers
    const nextStatus = input.status ?? existing.status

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

    if (input.maxPlayers !== undefined && nextMaxPlayers < currentGoingCount) {
      throw new AppError(
        409,
        'COURT_SLOTS_IN_USE',
        `Cannot reduce max players to ${nextMaxPlayers} because ${currentGoingCount} players are already confirmed Going.`,
      )
    }

    const [updated] = await tx
      .update(sessions)
      .set({
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.sessionDate !== undefined ? { sessionDate: input.sessionDate } : {}),
        ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
        ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.venue !== undefined ? { venue: input.venue } : {}),
        ...(input.courtDetails !== undefined ? { courtDetails: input.courtDetails } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        maxPlayers: nextMaxPlayers,
        ...(input.maxWaitlistPlayers !== undefined
          ? { maxWaitlistPlayers: input.maxWaitlistPlayers }
          : {}),
        ...(input.pricingMode !== undefined ? { pricingMode: input.pricingMode } : {}),
        ...(input.baseFeeMinor !== undefined ? { baseFeeMinor: input.baseFeeMinor } : {}),
        ...(input.totalCourtCostMinor !== undefined
          ? { totalCourtCostMinor: input.totalCourtCostMinor }
          : {}),
        ...(input.shuttleCostMinor !== undefined
          ? { shuttleCostMinor: input.shuttleCostMinor }
          : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.paymentUpi !== undefined ? { paymentUpi: input.paymentUpi } : {}),
        ...(input.paymentInstructions !== undefined
          ? { paymentInstructions: input.paymentInstructions }
          : {}),
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(sessions.id, sessionId))
      .returning()

    let promoted: PromotedParticipantInfo[] = []
    const isNowOpenForRsvp = nextStatus === 'open' || nextStatus === 'full'
    const capacityIncreased = nextMaxPlayers > existing.maxPlayers
    const reopenedFromLocked = existing.status === 'locked' && isNowOpenForRsvp
    if (isNowOpenForRsvp && (capacityIncreased || reopenedFromLocked)) {
      const openSlots = Math.max(0, nextMaxPlayers - currentGoingCount)
      if (openSlots > 0) {
        promoted = await promoteFromWaitlistTx(tx, sessionId, openSlots)
      }
    }

    let cancelledUserIds: string[] = []
    if (nextStatus === 'cancelled' && existing.status !== 'cancelled') {
      await tx
        .update(sessionParticipants)
        .set({ paymentStatus: 'refund_due', updatedAt: new Date() })
        .where(
          and(
            eq(sessionParticipants.sessionId, sessionId),
            eq(sessionParticipants.paymentStatus, 'paid'),
          ),
        )

      const affected = await tx
        .select({ userId: sessionParticipants.userId })
        .from(sessionParticipants)
        .where(
          and(
            eq(sessionParticipants.sessionId, sessionId),
            inArray(sessionParticipants.rsvpStatus, ['going', 'waitlist']),
          ),
        )
      cancelledUserIds = affected
        .map((r) => r.userId)
        .filter((uid): uid is string => Boolean(uid) && uid !== existing.creatorId)
    }

    await recalculateSessionPricingTx(tx, sessionId)
    const summary = await syncSessionCapacityStatusTx(tx, sessionId, nextMaxPlayers, nextStatus)

    return {
      session: { ...updated!, status: summary.status },
      promoted,
      cancelledUserIds,
      summary,
    }
  })

  if (txResult.promoted.length > 0) {
    await dispatchWaitlistPromotedNotifications(
      {
        id: txResult.session.id,
        title: txResult.session.title,
        creatorId: txResult.session.creatorId,
      },
      txResult.promoted,
      'capacity_expanded',
    )
  }

  if (txResult.cancelledUserIds.length > 0) {
    const uniqueCancelled = Array.from(new Set(txResult.cancelledUserIds))
    await db
      .insert(notifications)
      .values(
        uniqueCancelled.map((uid) => ({
          userId: uid,
          type: 'session_cancelled' as const,
          title: `Session Cancelled — ${txResult.session.title}`,
          body: `${txResult.session.title} on ${txResult.session.sessionDate} has been cancelled by the organizer.`,
          actionUrl: `/sessions/${txResult.session.id}`,
          metadata: { sessionId: txResult.session.id },
        })),
      )
      .catch((err) => {
        console.error('[racketpal-api] Failed to persist cancellation notifications:', err)
      })
  }

  return {
    session: txResult.session,
    promotedParticipants: txResult.promoted,
    sessionSummary: txResult.summary,
  }
}

export async function getPublicInviteByToken(token: string, actor?: ParticipantActor) {
  const [session] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.inviteToken, token))
    .limit(1)

  if (!session) {
    throw new AppError(404, 'NOT_FOUND', 'Invite link is invalid or session no longer exists')
  }

  const detail = await getSessionDetail(session.id, actor)

  const estimatedPerPlayerMinor =
    session.pricingMode === 'fixed_per_player'
      ? session.baseFeeMinor
      : Math.ceil(
          (session.totalCourtCostMinor + session.shuttleCostMinor) /
            Math.max(1, detail.going.length || session.maxPlayers) /
            100,
        ) * 100

  return {
    session: {
      id: session.id,
      title: session.title,
      sessionDate: session.sessionDate,
      startTime: session.startTime,
      endTime: session.endTime,
      timezone: session.timezone,
      venue: session.venue,
      courtDetails: session.courtDetails,
      notes: session.notes,
      maxPlayers: session.maxPlayers,
      maxWaitlistPlayers: session.maxWaitlistPlayers,
      pricingMode: session.pricingMode,
      baseFeeMinor: session.baseFeeMinor,
      totalCourtCostMinor: session.totalCourtCostMinor,
      shuttleCostMinor: session.shuttleCostMinor,
      currency: session.currency,
      status: session.status,
      inviteToken: session.inviteToken,
    },
    creatorName: detail.creator.name,
    courts: detail.courts,
    going: detail.going.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      paymentStatus: p.paymentStatus,
      isGuest: p.isGuest,
    })),
    waitlist: detail.waitlist.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      waitlistPosition: p.waitlistPosition,
      joinedAt: p.joinedAt,
    })),
    myParticipant: detail.myParticipant,
    estimatedPerPlayerMinor,
    sessionSummary: detail.sessionSummary,
  }
}
