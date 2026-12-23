import type { PlayerLevel, UserRole } from '@racketpal/shared'
import { and, count, eq, inArray, isNull } from 'drizzle-orm'
import { OAuth2Client } from 'google-auth-library'
import { env } from '../config/env.js'
import { db, notifications, refreshTokens, sessionParticipants, users } from '../db/index.js'
import { AppError } from '../utils/errors.js'
import { generateRefreshToken, hashToken, signAccessToken } from '../utils/jwt.js'
import { hashPassword, verifyPassword } from '../utils/password.js'

export interface PublicUser {
  id: string
  name: string
  email: string | null
  phone: string | null
  address: string | null
  avatarUrl: string | null
  playerLevel: PlayerLevel | null
  role: UserRole
  hasPassword: boolean
  defaultPaymentUpi: string | null
  defaultPaymentNote: string | null
  createdAt: Date
}

function toPublicUser(row: typeof users.$inferSelect): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    address: row.address,
    avatarUrl: row.avatarUrl,
    playerLevel: row.playerLevel,
    role: row.role,
    hasPassword: Boolean(row.passwordHash),
    defaultPaymentUpi: row.defaultPaymentUpi,
    defaultPaymentNote: row.defaultPaymentNote,
    createdAt: row.createdAt,
  }
}

async function resolveInitialUserRole(normalizedEmail: string): Promise<UserRole> {
  const [adminRow] = await db
    .select({ value: count() })
    .from(users)
    .where(and(eq(users.isGuest, false), eq(users.role, 'admin')))
  // Strictly single global admin: once an admin exists, all subsequent registrations are players
  if (Number(adminRow?.value ?? 0) > 0) {
    return 'player'
  }
  const bootstrapEmail = env.BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase()
  if (bootstrapEmail && bootstrapEmail !== normalizedEmail) {
    return 'player'
  }
  return 'admin'
}

async function issueSessionTokens(user: typeof users.$inferSelect, deviceInfo?: string) {
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  })
  const rawRefreshToken = generateRefreshToken()
  const tokenHash = hashToken(rawRefreshToken)
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000)

  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash,
    deviceInfo: deviceInfo?.slice(0, 255) ?? null,
    expiresAt,
  })

  const [unreadRow] = await db
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false)))

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    user: toPublicUser(user),
    unreadNotificationCount: Number(unreadRow?.value ?? 0),
  }
}

export async function registerUser(
  input: { name: string; email: string; password: string; phone?: string },
  deviceInfo?: string,
) {
  const normalizedEmail = input.email.toLowerCase()
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1)

  if (existing) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists')
  }

  const passwordHash = await hashPassword(input.password)
  const initialRole = await resolveInitialUserRole(normalizedEmail)
  const [created] = await db
    .insert(users)
    .values({
      name: input.name,
      email: normalizedEmail,
      phone: input.phone ?? null,
      role: initialRole,
      passwordHash,
      isGuest: false,
    })
    .returning()

  if (!created) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to create user account')
  }

  return issueSessionTokens(created, deviceInfo)
}

export async function checkEmailExists(email: string) {
  const normalizedEmail = email.toLowerCase()
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, normalizedEmail), eq(users.isGuest, false)))
    .limit(1)

  return { exists: Boolean(existing) }
}

export async function loginUser(
  input: { email: string; password: string },
  deviceInfo?: string,
) {
  const normalizedEmail = input.email.toLowerCase()
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1)

  if (!user || !user.passwordHash) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid email or password')
  }

  const valid = await verifyPassword(input.password, user.passwordHash)
  if (!valid) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid email or password')
  }

  return issueSessionTokens(user, deviceInfo)
}

export async function loginWithGoogle(idToken: string, deviceInfo?: string) {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError(400, 'BAD_REQUEST', 'Google Sign-In is not configured on this server')
  }

  const client = new OAuth2Client(env.GOOGLE_CLIENT_ID)
  const ticket = await client
    .verifyIdToken({
      idToken,
      audience: env.GOOGLE_CLIENT_ID,
    })
    .catch(() => null)

  const payload = ticket?.getPayload()
  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or unverified Google ID token')
  }

  const normalizedEmail = payload.email.toLowerCase()
  let [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1)

  if (!user) {
    const initialRole = await resolveInitialUserRole(normalizedEmail)
    const [created] = await db
      .insert(users)
      .values({
        name: payload.name || normalizedEmail.split('@')[0] || 'Player',
        email: normalizedEmail,
        avatarUrl: payload.picture ?? null,
        oauthProvider: 'google',
        oauthId: payload.sub,
        role: initialRole,
        isGuest: false,
      })
      .returning()
    user = created
  } else if (!user.oauthId) {
    const [updated] = await db
      .update(users)
      .set({
        oauthProvider: 'google',
        oauthId: payload.sub,
        avatarUrl: user.avatarUrl ?? payload.picture ?? null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning()
    user = updated
  }

  if (!user) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to sign in with Google')
  }

  return issueSessionTokens(user, deviceInfo)
}

export async function rotateRefreshToken(rawToken: string, deviceInfo?: string) {
  const tokenHash = hashToken(rawToken)

  const outcome = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .for('update')
      .limit(1)

    if (!existing) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid refresh token')
    }

    // Reuse detection: revoke all sessions and commit before throwing 401 so revocation persists
    if (existing.revokedAt) {
      await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, existing.userId), isNull(refreshTokens.revokedAt)))
      return { reused: true as const }
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
      throw new AppError(401, 'UNAUTHORIZED', 'Refresh token expired')
    }

    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, existing.userId))
      .limit(1)

    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'User not found')
    }

    const now = new Date()
    await tx
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(eq(refreshTokens.id, existing.id))

    const newRawRefresh = generateRefreshToken()
    const newHash = hashToken(newRawRefresh)
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000)

    await tx.insert(refreshTokens).values({
      userId: user.id,
      tokenHash: newHash,
      deviceInfo: deviceInfo?.slice(0, 255) ?? existing.deviceInfo,
      expiresAt,
    })

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    })

    return {
      reused: false as const,
      tokens: {
        accessToken,
        refreshToken: newRawRefresh,
        expiresIn: env.JWT_ACCESS_EXPIRES_IN,
        user: toPublicUser(user),
      },
    }
  })

  if (outcome.reused) {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Refresh token reuse detected. All sessions have been revoked.',
    )
  }

  return outcome.tokens
}

export async function revokeRefreshToken(rawToken?: string) {
  if (!rawToken) return
  const tokenHash = hashToken(rawToken)
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)))
}

export async function revokeAllUserTokens(userId: string) {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)))
}

export async function getProfile(userId: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found')
  }

  const [unreadRow] = await db
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))

  return {
    user: toPublicUser(user),
    unreadNotificationCount: Number(unreadRow?.value ?? 0),
  }
}

export async function updateProfile(
  userId: string,
  input: {
    name?: string
    phone?: string | null
    address?: string | null
    avatarUrl?: string | null
    playerLevel?: PlayerLevel | null
    defaultPaymentUpi?: string | null
    defaultPaymentNote?: string | null
  },
) {
  const [updated] = await db
    .update(users)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      ...(input.playerLevel !== undefined ? { playerLevel: input.playerLevel } : {}),
      ...(input.defaultPaymentUpi !== undefined
        ? { defaultPaymentUpi: input.defaultPaymentUpi }
        : {}),
      ...(input.defaultPaymentNote !== undefined
        ? { defaultPaymentNote: input.defaultPaymentNote }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId))
    .returning()

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'User not found')
  }

  return { user: toPublicUser(updated) }
}

export async function changePassword(
  userId: string,
  input: {
    currentPassword?: string
    newPassword: string
  },
  deviceInfo?: string,
) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found')
  }

  if (user.passwordHash) {
    if (!input.currentPassword) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Current password is required')
    }
    const valid = await verifyPassword(input.currentPassword, user.passwordHash)
    if (!valid) {
      throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect')
    }
    if (input.currentPassword === input.newPassword) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        'New password must be different from your current password',
      )
    }
  }

  const nextPasswordHash = await hashPassword(input.newPassword)

  return db.transaction(async (tx) => {
    const now = new Date()
    const [updated] = await tx
      .update(users)
      .set({
        passwordHash: nextPasswordHash,
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .returning()

    if (!updated) {
      throw new AppError(404, 'NOT_FOUND', 'User not found')
    }

    // Revoke all existing refresh tokens on other devices, then issue a fresh pair for this session
    await tx
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)))

    const rawRefreshToken = generateRefreshToken()
    const tokenHash = hashToken(rawRefreshToken)
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000)

    await tx.insert(refreshTokens).values({
      userId: updated.id,
      tokenHash,
      deviceInfo: deviceInfo?.slice(0, 255) ?? null,
      expiresAt,
    })

    const accessToken = signAccessToken({
      sub: updated.id,
      email: updated.email,
      name: updated.name,
      role: updated.role,
    })

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      user: toPublicUser(updated),
    }
  })
}

export async function claimGuestParticipations(userId: string, guestTokens: string[]) {
  const matched = await db
    .select({
      id: sessionParticipants.id,
      sessionId: sessionParticipants.sessionId,
      userId: sessionParticipants.userId,
    })
    .from(sessionParticipants)
    .where(
      and(
        inArray(sessionParticipants.guestToken, guestTokens),
        isNull(sessionParticipants.userId),
      ),
    )

  let claimedCount = 0
  for (const row of matched) {
    const [existingForUser] = await db
      .select({ id: sessionParticipants.id })
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.sessionId, row.sessionId),
          eq(sessionParticipants.userId, userId),
        ),
      )
      .limit(1)

    if (!existingForUser) {
      await db
        .update(sessionParticipants)
        .set({ userId, updatedAt: new Date() })
        .where(eq(sessionParticipants.id, row.id))
      claimedCount++
    }
  }

  return { claimedCount }
}
