import type { PlayerLevel } from '@racketpal/shared'
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm'
import { db, notifications, sessions, users } from '../db/index.js'
import { AppError } from '../utils/errors.js'

export async function listRegisteredUsers(search?: string) {
  const q = search?.trim()
  const conditions = [eq(users.isGuest, false)]

  if (q) {
    const pattern = `%${q}%`
    conditions.push(
      or(ilike(users.name, pattern), ilike(users.email, pattern), ilike(users.phone, pattern))!,
    )
  }

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      address: users.address,
      avatarUrl: users.avatarUrl,
      playerLevel: users.playerLevel,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(and(...conditions))
    .orderBy(asc(users.name))

  return { users: rows }
}

export async function updateRegisteredUser(
  targetUserId: string,
  input: {
    avatarUrl?: string | null
    playerLevel?: PlayerLevel | null
  },
) {
  const [updated] = await db
    .update(users)
    .set({
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      ...(input.playerLevel !== undefined ? { playerLevel: input.playerLevel } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(users.id, targetUserId), eq(users.isGuest, false)))
    .returning({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      address: users.address,
      avatarUrl: users.avatarUrl,
      playerLevel: users.playerLevel,
      role: users.role,
      createdAt: users.createdAt,
    })

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Registered user not found')
  }

  return { user: updated }
}

export async function transferAdminRole(actorUserId: string, targetUserId: string) {
  if (actorUserId === targetUserId) {
    throw new AppError(400, 'BAD_REQUEST', 'You are already the Global Admin')
  }

  return db.transaction(async (tx) => {
    const lockedRows = await tx
      .select({ id: users.id, role: users.role, isGuest: users.isGuest })
      .from(users)
      .where(inArray(users.id, [actorUserId, targetUserId]))
      .for('update')

    const actor = lockedRows.find((r) => r.id === actorUserId)
    const target = lockedRows.find((r) => r.id === targetUserId && !r.isGuest)

    if (!actor || actor.role !== 'admin') {
      throw new AppError(403, 'FORBIDDEN', 'Only the current Global Admin can transfer Admin ownership')
    }
    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'Target registered player not found')
    }
    if (target.role === 'admin') {
      throw new AppError(409, 'CONFLICT', 'This user is already an Admin')
    }

    const now = new Date()
    await tx
      .update(users)
      .set({ role: 'player', updatedAt: now })
      .where(eq(users.id, actorUserId))

    const [promoted] = await tx
      .update(users)
      .set({ role: 'admin', updatedAt: now })
      .where(eq(users.id, targetUserId))
      .returning({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        address: users.address,
        avatarUrl: users.avatarUrl,
        playerLevel: users.playerLevel,
        role: users.role,
        createdAt: users.createdAt,
      })

    return {
      previousAdminId: actorUserId,
      newAdmin: promoted!,
    }
  })
}

export async function sendSessionRegistrationNotifications(
  senderId: string,
  input: {
    userIds: string[]
    sessionIds: string[]
    message?: string
  },
) {
  const uniqueUserIds = Array.from(new Set(input.userIds))
  const uniqueSessionIds = Array.from(new Set(input.sessionIds))

  const [sender] = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.id, senderId))
    .limit(1)

  const targetSessions = await db
    .select({
      id: sessions.id,
      title: sessions.title,
      sessionDate: sessions.sessionDate,
      startTime: sessions.startTime,
      endTime: sessions.endTime,
      venue: sessions.venue,
      inviteToken: sessions.inviteToken,
    })
    .from(sessions)
    .where(inArray(sessions.id, uniqueSessionIds))
    .orderBy(asc(sessions.sessionDate), asc(sessions.startTime))

  if (targetSessions.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'No valid sessions found to notify about')
  }

  const recipients = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
    })
    .from(users)
    .where(and(eq(users.isGuest, false), inArray(users.id, uniqueUserIds)))

  if (recipients.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'No registered users found for the selected recipients')
  }

  const firstSession = targetSessions[0]!
  const title =
    targetSessions.length === 1
      ? `Registration Open: ${firstSession.title} (${firstSession.sessionDate})`
      : `Weekly Badminton Registration Open (${targetSessions.length} sessions)`

  const scheduleSummary = targetSessions
    .map(
      (s) =>
        `${s.sessionDate} (${s.startTime.slice(0, 5)}–${s.endTime.slice(0, 5)})${s.venue && s.venue !== 'TBD' ? ` at ${s.venue}` : ''}`,
    )
    .join(' • ')

  const customNote = input.message?.trim()
  const body = customNote ? `${customNote} — ${scheduleSummary}` : scheduleSummary
  const actionUrl =
    targetSessions.length === 1 ? `/invite/${firstSession.inviteToken}` : '/'

  await db.insert(notifications).values(
    recipients.map((recipient) => ({
      userId: recipient.id,
      type: 'session_invite' as const,
      title,
      body,
      actionUrl,
      metadata: {
        senderId,
        senderName: sender?.name ?? 'Organizer',
        sessionIds: targetSessions.map((s) => s.id),
        inviteTokens: targetSessions.map((s) => s.inviteToken),
      },
    })),
  )

  return {
    sentCount: recipients.length,
    recipients,
    sessions: targetSessions,
  }
}

export async function listUserNotifications(userId: string) {
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(30)

  const [unreadRow] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))

  return {
    notifications: rows,
    unreadCount: unreadRow?.total ?? 0,
  }
}

export async function markNotificationRead(userId: string, notificationId: string) {
  const [updated] = await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
    .returning()

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Notification not found')
  }

  return { notification: updated }
}

export async function markAllNotificationsRead(userId: string) {
  await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))

  return { success: true }
}
