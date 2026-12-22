import type { CourtSurface } from '@racketpal/shared'
import { and, asc, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'
import { courts, db, groupMembers, sessionCourts, sessionParticipants, sessions } from '../db/index.js'
import { AppError } from '../utils/errors.js'
import { recalculateSessionPricingTx } from './pricing.service.js'
import {
  dispatchWaitlistPromotedNotifications,
  lockSessionRowTx,
  promoteFromWaitlistTx,
  syncSessionCapacityStatusTx,
  type PromotedParticipantInfo,
} from './rsvp.service.js'

export interface ListCourtsFilters {
  groupId?: string
  surfaceType?: CourtSurface
  includeArchived?: boolean
}

export async function listAccessibleCourts(userId: string, filters: ListCourtsFilters = {}) {
  const memberships = await db
    .select({ groupId: groupMembers.groupId, role: groupMembers.role })
    .from(groupMembers)
    .where(eq(groupMembers.userId, userId))

  const memberGroupIds = memberships.map((m) => m.groupId)
  const adminGroupIds = new Set(
    memberships.filter((m) => m.role === 'admin').map((m) => m.groupId),
  )

  const conditions: SQL[] = []

  if (filters.groupId) {
    if (!memberGroupIds.includes(filters.groupId)) {
      throw new AppError(403, 'FORBIDDEN', 'You are not a member of this group')
    }
    conditions.push(eq(courts.groupId, filters.groupId))
  } else {
    const personalCond = and(eq(courts.createdBy, userId), isNull(courts.groupId))!
    if (memberGroupIds.length > 0) {
      conditions.push(or(personalCond, inArray(courts.groupId, memberGroupIds))!)
    } else {
      conditions.push(personalCond)
    }
  }

  if (filters.surfaceType) {
    conditions.push(eq(courts.surfaceType, filters.surfaceType))
  }

  if (!filters.includeArchived) {
    conditions.push(eq(courts.isArchived, false))
  }

  const rows = await db
    .select()
    .from(courts)
    .where(and(...conditions))
    .orderBy(asc(courts.name))

  return {
    courts: rows.map((row) => ({
      ...row,
      canManage: row.groupId ? adminGroupIds.has(row.groupId) : row.createdBy === userId,
    })),
  }
}

async function assertCanManageGroupCourts(userId: string, groupId: string) {
  const [membership] = await db
    .select({ role: groupMembers.role })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)))
    .limit(1)

  if (!membership || membership.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Group admin permission required to manage group courts')
  }
}

async function assertCanEditCourt(userId: string, court: typeof courts.$inferSelect) {
  if (court.groupId) {
    await assertCanManageGroupCourts(userId, court.groupId)
    return
  }
  if (court.createdBy !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to modify this court')
  }
}

export async function createCourt(
  userId: string,
  input: {
    groupId?: string | null
    name: string
    address?: string | null
    mapsUrl?: string | null
    defaultCourtNumber?: string | null
    hallNumber?: string | null
    surfaceType: CourtSurface
    hourlyRateMinor: number
    currency: string
    defaultPlayersPerCourt: number
    notes?: string | null
  },
) {
  if (input.groupId) {
    await assertCanManageGroupCourts(userId, input.groupId)
  }

  const [created] = await db
    .insert(courts)
    .values({
      groupId: input.groupId ?? null,
      createdBy: userId,
      name: input.name,
      address: input.address ?? null,
      mapsUrl: input.mapsUrl ?? null,
      defaultCourtNumber: input.defaultCourtNumber ?? null,
      hallNumber: input.hallNumber ?? null,
      surfaceType: input.surfaceType,
      hourlyRateMinor: input.hourlyRateMinor,
      currency: input.currency,
      defaultPlayersPerCourt: input.defaultPlayersPerCourt,
      notes: input.notes ?? null,
    })
    .returning()

  if (!created) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to save court')
  }

  return { court: created }
}

export async function updateCourt(
  userId: string,
  courtId: string,
  input: {
    groupId?: string | null
    name?: string
    address?: string | null
    mapsUrl?: string | null
    defaultCourtNumber?: string | null
    hallNumber?: string | null
    surfaceType?: CourtSurface
    hourlyRateMinor?: number
    currency?: string
    defaultPlayersPerCourt?: number
    notes?: string | null
  },
) {
  const [existing] = await db.select().from(courts).where(eq(courts.id, courtId)).limit(1)
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Saved court not found')
  }

  await assertCanEditCourt(userId, existing)

  if (input.groupId && input.groupId !== existing.groupId) {
    await assertCanManageGroupCourts(userId, input.groupId)
  }

  const [updated] = await db
    .update(courts)
    .set({
      ...(input.groupId !== undefined ? { groupId: input.groupId } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.mapsUrl !== undefined ? { mapsUrl: input.mapsUrl } : {}),
      ...(input.defaultCourtNumber !== undefined
        ? { defaultCourtNumber: input.defaultCourtNumber }
        : {}),
      ...(input.hallNumber !== undefined ? { hallNumber: input.hallNumber } : {}),
      ...(input.surfaceType !== undefined ? { surfaceType: input.surfaceType } : {}),
      ...(input.hourlyRateMinor !== undefined ? { hourlyRateMinor: input.hourlyRateMinor } : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
      ...(input.defaultPlayersPerCourt !== undefined
        ? { defaultPlayersPerCourt: input.defaultPlayersPerCourt }
        : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: new Date(),
    })
    .where(eq(courts.id, courtId))
    .returning()

  return { court: updated }
}

export async function archiveCourt(userId: string, courtId: string) {
  const [existing] = await db.select().from(courts).where(eq(courts.id, courtId)).limit(1)
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Saved court not found')
  }

  await assertCanEditCourt(userId, existing)

  const [archived] = await db
    .update(courts)
    .set({ isArchived: true, updatedAt: new Date() })
    .where(eq(courts.id, courtId))
    .returning()

  return { court: archived }
}

// --- Multi-Court Session Expansion ("+ Add Court") ---

function computeHourlyRateMinor(
  courtCostMinor: number,
  startTime: string,
  endTime: string,
): number {
  const [sh, sm] = startTime.split(':').map(Number)
  const [eh, em] = endTime.split(':').map(Number)
  if (
    sh === undefined ||
    sm === undefined ||
    eh === undefined ||
    em === undefined ||
    Number.isNaN(sh) ||
    Number.isNaN(sm) ||
    Number.isNaN(eh) ||
    Number.isNaN(em)
  ) {
    return courtCostMinor
  }
  const durationMinutes = eh * 60 + em - (sh * 60 + sm)
  if (durationMinutes <= 0) return courtCostMinor
  return Math.round(courtCostMinor / (durationMinutes / 60))
}

export async function addCourtToSession(
  sessionId: string,
  userId: string,
  input: {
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
    expandMaxPlayers: boolean
    saveToDirectory: boolean
  },
) {
  const txResult = await db.transaction(async (tx) => {
    const session = await lockSessionRowTx(tx, sessionId)

    if (session.status === 'completed' || session.status === 'cancelled') {
      throw new AppError(
        409,
        'SESSION_LOCKED',
        `Cannot add a court because this session is ${session.status}`,
      )
    }

    const slotStart = input.startTime ?? session.startTime
    const slotEnd = input.endTime ?? session.endTime

    let linkedCourtId = input.courtId ?? null
    if (!linkedCourtId && input.saveToDirectory) {
      const [savedCourt] = await tx
        .insert(courts)
        .values({
          groupId: session.groupId,
          createdBy: userId,
          name: input.courtName,
          address: input.address ?? null,
          mapsUrl: input.mapsUrl ?? null,
          defaultCourtNumber: input.courtNumber ?? null,
          surfaceType: input.surfaceType,
          hourlyRateMinor: computeHourlyRateMinor(input.courtCostMinor, slotStart, slotEnd),
          currency: session.currency,
          defaultPlayersPerCourt: input.addedPlayerSlots,
        })
        .returning({ id: courts.id })
      linkedCourtId = savedCourt?.id ?? null
    }

    const [createdCourt] = await tx
      .insert(sessionCourts)
      .values({
        sessionId,
        courtId: linkedCourtId,
        courtName: input.courtName,
        courtNumber: input.courtNumber ?? null,
        surfaceType: input.surfaceType,
        address: input.address ?? null,
        mapsUrl: input.mapsUrl ?? null,
        startTime: input.startTime ?? session.startTime,
        endTime: input.endTime ?? session.endTime,
        courtCostMinor: input.courtCostMinor,
        addedPlayerSlots: input.addedPlayerSlots,
      })
      .returning()

    const [costSumRow] = await tx
      .select({
        totalCost: sql<number>`coalesce(sum(${sessionCourts.courtCostMinor}), 0)::int`,
      })
      .from(sessionCourts)
      .where(eq(sessionCourts.sessionId, sessionId))

    const nextTotalCourtCostMinor = costSumRow?.totalCost ?? input.courtCostMinor
    const nextMaxPlayers = input.expandMaxPlayers
      ? session.maxPlayers + input.addedPlayerSlots
      : session.maxPlayers

    await tx
      .update(sessions)
      .set({
        totalCourtCostMinor: nextTotalCourtCostMinor,
        maxPlayers: nextMaxPlayers,
        updatedAt: new Date(),
      })
      .where(eq(sessions.id, sessionId))

    let promoted: PromotedParticipantInfo[] = []
    if (input.expandMaxPlayers && (session.status === 'open' || session.status === 'full')) {
      promoted = await promoteFromWaitlistTx(tx, sessionId, input.addedPlayerSlots)
    }

    await recalculateSessionPricingTx(tx, sessionId)
    const summary = await syncSessionCapacityStatusTx(tx, sessionId, nextMaxPlayers, session.status)

    return {
      session: { id: session.id, title: session.title, creatorId: session.creatorId },
      sessionCourt: createdCourt!,
      sessionSummary: {
        ...summary,
        totalCourtCostMinor: nextTotalCourtCostMinor,
      },
      promotedParticipants: promoted,
    }
  })

  if (txResult.promotedParticipants.length > 0) {
    await dispatchWaitlistPromotedNotifications(
      txResult.session,
      txResult.promotedParticipants,
      'court_added',
    )
  }

  return {
    sessionCourt: txResult.sessionCourt,
    sessionSummary: txResult.sessionSummary,
    promotedParticipants: txResult.promotedParticipants,
  }
}

export async function updateSessionCourt(
  sessionId: string,
  sessionCourtId: string,
  input: {
    courtName?: string
    courtNumber?: string | null
    surfaceType?: CourtSurface
    address?: string | null
    mapsUrl?: string | null
    startTime?: string
    endTime?: string
    courtCostMinor?: number
    addedPlayerSlots?: number
  },
) {
  return db.transaction(async (tx) => {
    const session = await lockSessionRowTx(tx, sessionId)

    if (session.status === 'completed' || session.status === 'cancelled') {
      throw new AppError(
        409,
        'SESSION_LOCKED',
        `Cannot update courts because this session is ${session.status}`,
      )
    }

    const [existing] = await tx
      .select()
      .from(sessionCourts)
      .where(and(eq(sessionCourts.id, sessionCourtId), eq(sessionCourts.sessionId, sessionId)))
      .limit(1)

    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Booked court not found on this session')
    }

    const [updated] = await tx
      .update(sessionCourts)
      .set({
        ...(input.courtName !== undefined ? { courtName: input.courtName } : {}),
        ...(input.courtNumber !== undefined ? { courtNumber: input.courtNumber } : {}),
        ...(input.surfaceType !== undefined ? { surfaceType: input.surfaceType } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.mapsUrl !== undefined ? { mapsUrl: input.mapsUrl } : {}),
        ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
        ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
        ...(input.courtCostMinor !== undefined ? { courtCostMinor: input.courtCostMinor } : {}),
        ...(input.addedPlayerSlots !== undefined
          ? { addedPlayerSlots: input.addedPlayerSlots }
          : {}),
      })
      .where(eq(sessionCourts.id, sessionCourtId))
      .returning()

    const [costSumRow] = await tx
      .select({
        totalCost: sql<number>`coalesce(sum(${sessionCourts.courtCostMinor}), 0)::int`,
      })
      .from(sessionCourts)
      .where(eq(sessionCourts.sessionId, sessionId))

    const nextTotalCourtCostMinor = costSumRow?.totalCost ?? 0
    await tx
      .update(sessions)
      .set({ totalCourtCostMinor: nextTotalCourtCostMinor, updatedAt: new Date() })
      .where(eq(sessions.id, sessionId))

    await recalculateSessionPricingTx(tx, sessionId)

    return {
      sessionCourt: updated!,
      totalCourtCostMinor: nextTotalCourtCostMinor,
      maxPlayers: session.maxPlayers,
    }
  })
}

export async function removeSessionCourt(
  sessionId: string,
  sessionCourtId: string,
  reduceMaxPlayers = false,
) {
  return db.transaction(async (tx) => {
    const session = await lockSessionRowTx(tx, sessionId)

    if (session.status === 'completed' || session.status === 'cancelled') {
      throw new AppError(
        409,
        'SESSION_LOCKED',
        `Cannot remove courts because this session is ${session.status}`,
      )
    }

    const [target] = await tx
      .select()
      .from(sessionCourts)
      .where(and(eq(sessionCourts.id, sessionCourtId), eq(sessionCourts.sessionId, sessionId)))
      .limit(1)

    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'Booked court not found on this session')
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
    if (reduceMaxPlayers) {
      nextMaxPlayers = Math.max(1, session.maxPlayers - target.addedPlayerSlots)
      if (nextMaxPlayers < currentGoingCount) {
        throw new AppError(
          409,
          'COURT_SLOTS_IN_USE',
          `Cannot shrink max players to ${nextMaxPlayers} because ${currentGoingCount} players are already confirmed Going. Move players to waitlist or keep max players unchanged.`,
        )
      }
    }

    await tx.delete(sessionCourts).where(eq(sessionCourts.id, sessionCourtId))

    const [costSumRow] = await tx
      .select({
        totalCost: sql<number>`coalesce(sum(${sessionCourts.courtCostMinor}), 0)::int`,
      })
      .from(sessionCourts)
      .where(eq(sessionCourts.sessionId, sessionId))

    const nextTotalCourtCostMinor = costSumRow?.totalCost ?? 0

    await tx
      .update(sessions)
      .set({
        totalCourtCostMinor: nextTotalCourtCostMinor,
        maxPlayers: nextMaxPlayers,
        updatedAt: new Date(),
      })
      .where(eq(sessions.id, sessionId))

    await recalculateSessionPricingTx(tx, sessionId)
    const summary = await syncSessionCapacityStatusTx(tx, sessionId, nextMaxPlayers, session.status)

    return {
      removedId: sessionCourtId,
      sessionSummary: {
        ...summary,
        totalCourtCostMinor: nextTotalCourtCostMinor,
      },
    }
  })
}
