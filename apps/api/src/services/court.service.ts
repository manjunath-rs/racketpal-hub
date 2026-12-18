import type { CourtSurface } from '@racketpal/shared'
import { and, asc, eq, inArray, isNull, or, type SQL } from 'drizzle-orm'
import { courts, db, groupMembers } from '../db/index.js'
import { AppError } from '../utils/errors.js'

export interface ListCourtsFilters {
  groupId?: string
  surfaceType?: CourtSurface
  includeArchived?: boolean
}

export async function listAccessibleCourts(userId: string, filters: ListCourtsFilters = {}) {
  const memberships = await db
    .select({ groupId: groupMembers.groupId })
    .from(groupMembers)
    .where(eq(groupMembers.userId, userId))

  const memberGroupIds = memberships.map((m) => m.groupId)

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

  return { courts: rows }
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
