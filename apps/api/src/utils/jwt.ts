import { createHash, randomBytes } from 'node:crypto'
import type { UserRole } from '@racketpal/shared'
import jwt, { type SignOptions } from 'jsonwebtoken'
import { env } from '../config/env.js'

export interface AccessTokenPayload {
  sub: string
  email: string | null
  name: string
  role?: UserRole
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
    algorithm: 'HS256',
  }
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, options)
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] })
    if (typeof decoded !== 'object' || decoded === null || typeof decoded.sub !== 'string') {
      return null
    }
    const base: AccessTokenPayload = {
      sub: decoded.sub,
      email: typeof decoded.email === 'string' ? decoded.email : null,
      name: typeof decoded.name === 'string' ? decoded.name : '',
    }
    if (decoded.role === 'admin' || decoded.role === 'player') {
      base.role = decoded.role
    }
    return base
  } catch {
    return null
  }
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url')
}

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex')
}

export function generateInviteCode(bytes = 9): string {
  return randomBytes(bytes).toString('base64url')
}
