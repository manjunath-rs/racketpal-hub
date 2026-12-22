import { avatarUrlSchema, changePasswordSchema, registerSchema } from '@racketpal/shared'
import cookieParser from 'cookie-parser'
import express from 'express'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { parseDurationMs } from '../src/config/env.js'
import { requireUser } from '../src/middleware/auth.js'
import { errorHandler } from '../src/middleware/errorHandler.js'
import { validateBody } from '../src/middleware/validate.js'
import { ACCESS_COOKIE_NAME } from '../src/utils/cookies.js'
import {
  generateInviteCode,
  generateRefreshToken,
  hashToken,
  signAccessToken,
  verifyAccessToken,
} from '../src/utils/jwt.js'
import { hashPassword, verifyPassword } from '../src/utils/password.js'

describe('Auth crypto & middleware (unit)', () => {
  it('hashes and verifies passwords with scrypt timingSafeEqual', async () => {
    const hash = await hashPassword('Badminton2026!')
    expect(hash).toContain(':')
    expect(await verifyPassword('Badminton2026!', hash)).toBe(true)
    expect(await verifyPassword('WrongPassword!', hash)).toBe(false)
  })

  it('signs and verifies HS256 JWT access tokens & hashes refresh tokens deterministically', () => {
    const token = signAccessToken({
      sub: 'user-123',
      email: 'rahul@example.com',
      name: 'Rahul',
    })
    const decoded = verifyAccessToken(token)
    expect(decoded).toEqual({
      sub: 'user-123',
      email: 'rahul@example.com',
      name: 'Rahul',
    })
    expect(verifyAccessToken(`${token}tampered`)).toBeNull()

    const refresh = generateRefreshToken()
    expect(refresh.length).toBeGreaterThan(32)
    expect(hashToken(refresh)).toHaveLength(64)
    expect(hashToken(refresh)).toBe(hashToken(refresh))
    expect(generateInviteCode()).toBeTruthy()
  })

  it('accepts BOTH Authorization: Bearer (mobile) and HTTP-only cookie (web) in requireUser', async () => {
    const app = express()
    app.use(cookieParser())
    app.get('/protected', requireUser, (req, res) => {
      res.json({ user: req.authUser })
    })
    app.use(errorHandler)

    const accessToken = signAccessToken({
      sub: 'u-dual-1',
      email: 'priya@example.com',
      name: 'Priya',
    })

    // Unauthenticated -> 401
    const unauthRes = await request(app).get('/protected')
    expect(unauthRes.status).toBe(401)
    expect(unauthRes.body.error.code).toBe('UNAUTHORIZED')

    // Mobile Bearer token -> 200
    const bearerRes = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${accessToken}`)
    expect(bearerRes.status).toBe(200)
    expect(bearerRes.body.user.id).toBe('u-dual-1')

    // Web HTTP-only cookie -> 200
    const cookieRes = await request(app)
      .get('/protected')
      .set('Cookie', [`${ACCESS_COOKIE_NAME}=${accessToken}`])
    expect(cookieRes.status).toBe(200)
    expect(cookieRes.body.user.email).toBe('priya@example.com')
  })

  it('returns 422 VALIDATION_ERROR via validateBody for invalid payloads', async () => {
    const app = express()
    app.use(express.json())
    app.post('/register', validateBody(registerSchema), (_req, res) => {
      res.status(201).json({ ok: true })
    })
    app.use(errorHandler)

    const res = await request(app).post('/register').send({
      name: '',
      email: 'not-an-email',
      password: '123',
    })
    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(res.body.error.details.fieldErrors).toBeTruthy()
  })

  it('validates avatarUrlSchema against XSS payloads and parses cookie durations', () => {
    expect(avatarUrlSchema.safeParse('https://cdn.example.com/a.jpg').success).toBe(true)
    expect(avatarUrlSchema.safeParse('data:image/jpeg;base64,/9j/4AAQSkZJRg==').success).toBe(true)
    expect(avatarUrlSchema.safeParse('javascript:alert(1)').success).toBe(false)
    expect(avatarUrlSchema.safeParse('data:text/html;base64,PHNjcmlwdD4=').success).toBe(false)

    expect(parseDurationMs('15m', 1000)).toBe(15 * 60 * 1000)
    expect(parseDurationMs('2h', 1000)).toBe(2 * 60 * 60 * 1000)
    expect(parseDurationMs('invalid', 5000)).toBe(5000)
  })

  it('returns 403 FORBIDDEN (not 500) for disallowed CORS origins', async () => {
    const app = createApp()
    const res = await request(app)
      .get('/api/v1/health?db=false')
      .set('Origin', 'https://evil.example.com')
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('FORBIDDEN')
  })

  it('validates changePasswordSchema matching confirmation and min length', () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'OldPassword1!',
        newPassword: 'NewPassword2!',
        confirmPassword: 'NewPassword2!',
      }).success,
    ).toBe(true)

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'OldPassword1!',
        newPassword: 'NewPassword2!',
        confirmPassword: 'MismatchPassword!',
      }).success,
    ).toBe(false)

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'OldPassword1!',
        newPassword: 'short',
        confirmPassword: 'short',
      }).success,
    ).toBe(false)
  })
})
