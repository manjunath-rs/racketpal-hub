import type { UserRole } from '@racketpal/shared'
import { and, eq } from 'drizzle-orm'
import type { NextFunction, Request, Response } from 'express'
import { db, groupMembers, sessionParticipants, sessions, users } from '../db/index.js'
import { ACCESS_COOKIE_NAME } from '../utils/cookies.js'
import { AppError } from '../utils/errors.js'
import { verifyAccessToken } from '../utils/jwt.js'

export interface AuthUser {
  id: string
  email: string | null
  name: string
  role?: UserRole
}

export interface ParticipantActor {
  type: 'user' | 'guest'
  userId?: string
  guestToken?: string
  participantId?: string
}

export interface GroupMembershipContext {
  id: string
  groupId: string
  userId: string
  role: 'admin' | 'member'
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthUser
      participantActor?: ParticipantActor
      groupMembership?: GroupMembershipContext
    }
  }
}

export function extractAccessToken(req: Request): string | null {
  const authHeader = req.headers.authorization
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim()
    if (token) return token
  }
  const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME]
  if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
    return cookieToken.trim()
  }
  return null
}

export function attachOptionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractAccessToken(req)
  if (token) {
    const payload = verifyAccessToken(token)
    if (payload) {
      req.authUser = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
      }
    }
  }
  next()
}

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  const token = extractAccessToken(req)
  if (!token) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'))
  }
  const payload = verifyAccessToken(token)
  if (!payload) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired access token'))
  }
  req.authUser = {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
    role: payload.role,
  }
  next()
}

export async function isGlobalAdmin(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  return row?.role === 'admin'
}

export async function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.authUser) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'))
  }
  const admin = await isGlobalAdmin(req.authUser.id)
  if (!admin) {
    return next(new AppError(403, 'FORBIDDEN', 'Admin permission required'))
  }
  req.authUser.role = 'admin'
  next()
}

export async function resolveParticipantActor(req: Request, _res: Response, next: NextFunction) {
  const token = extractAccessToken(req)
  if (token) {
    const payload = verifyAccessToken(token)
    if (payload) {
      req.authUser = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
      }
      req.participantActor = { type: 'user', userId: payload.sub }
      return next()
    }
  }

  const sessionId = typeof req.params.id === 'string' ? req.params.id : undefined
  const headerGuestToken = req.headers['x-guest-token']
  const cookieGuestToken = sessionId ? req.cookies?.[`rp_guest_${sessionId}`] : undefined
  const guestToken =
    typeof headerGuestToken === 'string' && headerGuestToken.trim()
      ? headerGuestToken.trim()
      : typeof cookieGuestToken === 'string' && cookieGuestToken.trim()
        ? cookieGuestToken.trim()
        : null

  if (guestToken) {
    const [participant] = await db
      .select({ id: sessionParticipants.id, sessionId: sessionParticipants.sessionId })
      .from(sessionParticipants)
      .where(eq(sessionParticipants.guestToken, guestToken))
      .limit(1)

    if (participant && (!sessionId || participant.sessionId === sessionId)) {
      req.participantActor = {
        type: 'guest',
        guestToken,
        participantId: participant.id,
      }
    }
  }

  next()
}

export function requireGroupMember(paramName = 'id') {
  return async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'))
    }
    const groupId = req.params[paramName]
    if (typeof groupId !== 'string') {
      return next(new AppError(400, 'BAD_REQUEST', 'Missing group id parameter'))
    }

    const [membership] = await db
      .select({
        id: groupMembers.id,
        groupId: groupMembers.groupId,
        userId: groupMembers.userId,
        role: groupMembers.role,
      })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, req.authUser.id)))
      .limit(1)

    if (!membership) {
      return next(new AppError(403, 'FORBIDDEN', 'You are not a member of this group'))
    }

    req.groupMembership = membership
    next()
  }
}

export function requireGroupAdmin(paramName = 'id') {
  return async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'))
    }
    const groupId = req.params[paramName]
    if (typeof groupId !== 'string') {
      return next(new AppError(400, 'BAD_REQUEST', 'Missing group id parameter'))
    }

    const [membership] = await db
      .select({
        id: groupMembers.id,
        groupId: groupMembers.groupId,
        userId: groupMembers.userId,
        role: groupMembers.role,
      })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, req.authUser.id)))
      .limit(1)

    if (!membership || membership.role !== 'admin') {
      return next(new AppError(403, 'FORBIDDEN', 'Group admin permission required'))
    }

    req.groupMembership = membership
    next()
  }
}

export function requireSessionAdmin(paramName = 'id') {
  return async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'))
    }
    const sessionId = req.params[paramName]
    if (typeof sessionId !== 'string') {
      return next(new AppError(400, 'BAD_REQUEST', 'Missing session id parameter'))
    }

    const [session] = await db
      .select({ id: sessions.id, creatorId: sessions.creatorId, groupId: sessions.groupId })
      .from(sessions)
      .where(eq(sessions.id, sessionId))
      .limit(1)

    if (!session) {
      return next(new AppError(404, 'NOT_FOUND', 'Session not found'))
    }

    if (session.creatorId === req.authUser.id || (await isGlobalAdmin(req.authUser.id))) {
      return next()
    }

    if (session.groupId) {
      const [membership] = await db
        .select({ role: groupMembers.role })
        .from(groupMembers)
        .where(
          and(eq(groupMembers.groupId, session.groupId), eq(groupMembers.userId, req.authUser.id)),
        )
        .limit(1)
      if (membership?.role === 'admin') {
        return next()
      }
    }

    return next(new AppError(403, 'FORBIDDEN', 'Session organizer permission required'))
  }
}
