import { and, asc, count, desc, eq, gte, inArray } from 'drizzle-orm'
import {
  courts,
  db,
  groupMembers,
  groups,
  recurringSchedules,
  sessions,
  users,
} from '../db/index.js'
import { AppError } from '../utils/errors.js'
import { generateInviteCode } from '../utils/jwt.js'

export async function listUserGroups(userId: string) {
  const memberships = await db
    .select({
      group: groups,
      myRole: groupMembers.role,
      joinedAt: groupMembers.joinedAt,
    })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(eq(groupMembers.userId, userId))
    .orderBy(desc(groups.createdAt))

  if (memberships.length === 0) {
    return { groups: [] }
  }

  const groupIds = memberships.map((m) => m.group.id)
  const counts = await db
    .select({
      groupId: groupMembers.groupId,
      memberCount: count(),
    })
    .from(groupMembers)
    .where(inArray(groupMembers.groupId, groupIds))
    .groupBy(groupMembers.groupId)

  const countMap = new Map(counts.map((c) => [c.groupId, Number(c.memberCount)]))

  return {
    groups: memberships.map((m) => ({
      ...m.group,
      myRole: m.myRole,
      memberCount: countMap.get(m.group.id) ?? 1,
    })),
  }
}

export async function createGroup(
  userId: string,
  input: {
    name: string
    description?: string
    defaultCourtId?: string | null
    defaultVenue?: string
    defaultMaxPlayers: number
    defaultCurrency: string
    defaultPaymentUpi?: string
    defaultPaymentInstructions?: string
  },
) {
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(groups)
      .values({
        name: input.name,
        description: input.description ?? null,
        creatorId: userId,
        defaultCourtId: input.defaultCourtId ?? null,
        defaultVenue: input.defaultVenue ?? null,
        defaultMaxPlayers: input.defaultMaxPlayers,
        defaultCurrency: input.defaultCurrency,
        defaultPaymentUpi: input.defaultPaymentUpi ?? null,
        defaultPaymentInstructions: input.defaultPaymentInstructions ?? null,
        inviteCode: generateInviteCode(9),
      })
      .returning()

    if (!created) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to create group')
    }

    await tx.insert(groupMembers).values({
      groupId: created.id,
      userId,
      role: 'admin',
    })

    return {
      group: {
        ...created,
        myRole: 'admin' as const,
        memberCount: 1,
      },
    }
  })
}

export async function getGroupDetail(groupId: string, myRole: 'admin' | 'member') {
  const [group] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1)
  if (!group) {
    throw new AppError(404, 'NOT_FOUND', 'Group not found')
  }

  const members = await db
    .select({
      id: groupMembers.id,
      userId: groupMembers.userId,
      role: groupMembers.role,
      nickname: groupMembers.nickname,
      joinedAt: groupMembers.joinedAt,
      name: users.name,
      email: users.email,
      phone: users.phone,
      avatarUrl: users.avatarUrl,
    })
    .from(groupMembers)
    .innerJoin(users, eq(users.id, groupMembers.userId))
    .where(eq(groupMembers.groupId, groupId))
    .orderBy(asc(groupMembers.joinedAt))

  const groupCourts = await db
    .select()
    .from(courts)
    .where(and(eq(courts.groupId, groupId), eq(courts.isArchived, false)))
    .orderBy(asc(courts.name))

  const today = new Date().toISOString().slice(0, 10)
  const upcomingSessions = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.groupId, groupId), gte(sessions.sessionDate, today)))
    .orderBy(asc(sessions.sessionDate), asc(sessions.startTime))
    .limit(20)

  const schedules = await db
    .select()
    .from(recurringSchedules)
    .where(eq(recurringSchedules.groupId, groupId))
    .orderBy(asc(recurringSchedules.dayOfWeek), asc(recurringSchedules.startTime))

  return {
    group,
    myRole,
    members,
    courts: groupCourts,
    upcomingSessions,
    schedules,
  }
}

export async function updateGroup(
  groupId: string,
  input: {
    name?: string
    description?: string
    defaultCourtId?: string | null
    defaultVenue?: string
    defaultMaxPlayers?: number
    defaultCurrency?: string
    defaultPaymentUpi?: string
    defaultPaymentInstructions?: string
  },
) {
  const [updated] = await db
    .update(groups)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.defaultCourtId !== undefined ? { defaultCourtId: input.defaultCourtId } : {}),
      ...(input.defaultVenue !== undefined ? { defaultVenue: input.defaultVenue } : {}),
      ...(input.defaultMaxPlayers !== undefined
        ? { defaultMaxPlayers: input.defaultMaxPlayers }
        : {}),
      ...(input.defaultCurrency !== undefined ? { defaultCurrency: input.defaultCurrency } : {}),
      ...(input.defaultPaymentUpi !== undefined
        ? { defaultPaymentUpi: input.defaultPaymentUpi }
        : {}),
      ...(input.defaultPaymentInstructions !== undefined
        ? { defaultPaymentInstructions: input.defaultPaymentInstructions }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(groups.id, groupId))
    .returning()

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Group not found')
  }

  return { group: updated }
}

export async function deleteGroup(groupId: string) {
  const [deleted] = await db
    .delete(groups)
    .where(eq(groups.id, groupId))
    .returning({ id: groups.id })

  if (!deleted) {
    throw new AppError(404, 'NOT_FOUND', 'Group not found')
  }

  return { deletedId: deleted.id }
}

export async function joinGroupByInviteCode(userId: string, inviteCode: string) {
  const [group] = await db
    .select()
    .from(groups)
    .where(eq(groups.inviteCode, inviteCode))
    .limit(1)

  if (!group) {
    throw new AppError(404, 'NOT_FOUND', 'Invalid or expired group invite link')
  }

  const [existing] = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, group.id), eq(groupMembers.userId, userId)))
    .limit(1)

  if (existing) {
    return { group, membership: existing, alreadyMember: true }
  }

  const [membership] = await db
    .insert(groupMembers)
    .values({
      groupId: group.id,
      userId,
      role: 'member',
    })
    .returning()

  return { group, membership, alreadyMember: false }
}

export async function updateGroupMember(
  groupId: string,
  memberId: string,
  input: { role?: 'admin' | 'member'; nickname?: string | null },
) {
  return db.transaction(async (tx) => {
    // Lock group row to serialize admin-count checks
    const [group] = await tx
      .select({ id: groups.id })
      .from(groups)
      .where(eq(groups.id, groupId))
      .for('update')
      .limit(1)

    if (!group) {
      throw new AppError(404, 'NOT_FOUND', 'Group not found')
    }

    const [target] = await tx
      .select()
      .from(groupMembers)
      .where(and(eq(groupMembers.id, memberId), eq(groupMembers.groupId, groupId)))
      .limit(1)

    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'Group member not found')
    }

    if (input.role === 'member' && target.role === 'admin') {
      const [adminCountRow] = await tx
        .select({ value: count() })
        .from(groupMembers)
        .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.role, 'admin')))

      if (Number(adminCountRow?.value ?? 0) <= 1) {
        throw new AppError(409, 'CONFLICT', 'Cannot demote the last remaining group admin')
      }
    }

    const [updated] = await tx
      .update(groupMembers)
      .set({
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.nickname !== undefined ? { nickname: input.nickname } : {}),
      })
      .where(eq(groupMembers.id, memberId))
      .returning()

    return { member: updated }
  })
}

export async function removeGroupMember(
  groupId: string,
  memberId: string,
  actorUserId: string,
  actorRole: 'admin' | 'member',
) {
  return db.transaction(async (tx) => {
    // Lock group row to serialize admin-count checks
    const [group] = await tx
      .select({ id: groups.id })
      .from(groups)
      .where(eq(groups.id, groupId))
      .for('update')
      .limit(1)

    if (!group) {
      throw new AppError(404, 'NOT_FOUND', 'Group not found')
    }

    const [target] = await tx
      .select()
      .from(groupMembers)
      .where(and(eq(groupMembers.id, memberId), eq(groupMembers.groupId, groupId)))
      .limit(1)

    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'Group member not found')
    }

    const isSelf = target.userId === actorUserId
    if (!isSelf && actorRole !== 'admin') {
      throw new AppError(403, 'FORBIDDEN', 'Only group admins can remove other members')
    }

    if (target.role === 'admin') {
      const [adminCountRow] = await tx
        .select({ value: count() })
        .from(groupMembers)
        .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.role, 'admin')))

      if (Number(adminCountRow?.value ?? 0) <= 1) {
        throw new AppError(
          409,
          'CONFLICT',
          'Promote another member to admin before leaving or removing the last admin',
        )
      }
    }

    await tx.delete(groupMembers).where(eq(groupMembers.id, memberId))
    return { removedId: memberId }
  })
}
