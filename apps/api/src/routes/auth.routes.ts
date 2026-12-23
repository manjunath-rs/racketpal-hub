import {
  changePasswordSchema,
  checkEmailSchema,
  claimGuestSchema,
  loginSchema,
  refreshTokenSchema,
  registerSchema,
  updateProfileSchema,
} from '@racketpal/shared'
import { Router } from 'express'
import { z } from 'zod'
import { requireUser } from '../middleware/auth.js'
import { authRateLimiter } from '../middleware/rateLimit.js'
import { validateBody } from '../middleware/validate.js'
import * as authService from '../services/auth.service.js'
import { clearAuthCookies, REFRESH_COOKIE_NAME, setAuthCookies } from '../utils/cookies.js'
import { AppError } from '../utils/errors.js'

export const authRouter = Router()

const googleAuthSchema = z.object({
  idToken: z.string().min(10),
})

authRouter.post('/register', authRateLimiter, validateBody(registerSchema), async (req, res) => {
  const deviceInfo = req.headers['user-agent']
  const result = await authService.registerUser(req.body, deviceInfo)
  setAuthCookies(res, result.accessToken, result.refreshToken)
  res.status(201).json(result)
})

authRouter.post('/check-email', authRateLimiter, validateBody(checkEmailSchema), async (req, res) => {
  const result = await authService.checkEmailExists(req.body.email)
  res.status(200).json(result)
})

authRouter.post('/login', authRateLimiter, validateBody(loginSchema), async (req, res) => {
  const deviceInfo = req.headers['user-agent']
  const result = await authService.loginUser(req.body, deviceInfo)
  setAuthCookies(res, result.accessToken, result.refreshToken)
  res.status(200).json(result)
})

authRouter.post('/google', authRateLimiter, validateBody(googleAuthSchema), async (req, res) => {
  const deviceInfo = req.headers['user-agent']
  const result = await authService.loginWithGoogle(req.body.idToken, deviceInfo)
  setAuthCookies(res, result.accessToken, result.refreshToken)
  res.status(200).json(result)
})

authRouter.post('/refresh', authRateLimiter, validateBody(refreshTokenSchema), async (req, res) => {
  const rawToken =
    (typeof req.body.refreshToken === 'string' && req.body.refreshToken) ||
    (typeof req.cookies?.[REFRESH_COOKIE_NAME] === 'string' && req.cookies[REFRESH_COOKIE_NAME]) ||
    null

  if (!rawToken) {
    throw new AppError(401, 'UNAUTHORIZED', 'Missing refresh token')
  }

  const result = await authService.rotateRefreshToken(rawToken, req.headers['user-agent'])
  setAuthCookies(res, result.accessToken, result.refreshToken)
  res.status(200).json(result)
})

authRouter.post('/logout', async (req, res) => {
  const rawToken =
    (typeof req.body?.refreshToken === 'string' && req.body.refreshToken) ||
    (typeof req.cookies?.[REFRESH_COOKIE_NAME] === 'string' && req.cookies[REFRESH_COOKIE_NAME]) ||
    undefined

  await authService.revokeRefreshToken(rawToken)
  clearAuthCookies(res)
  res.status(200).json({ ok: true })
})

authRouter.post('/logout-all', requireUser, async (req, res) => {
  await authService.revokeAllUserTokens(req.authUser!.id)
  clearAuthCookies(res)
  res.status(200).json({ ok: true })
})

authRouter.get('/me', requireUser, async (req, res) => {
  const data = await authService.getProfile(req.authUser!.id)
  res.status(200).json(data)
})

authRouter.patch('/me', requireUser, validateBody(updateProfileSchema), async (req, res) => {
  const data = await authService.updateProfile(req.authUser!.id, req.body)
  res.status(200).json(data)
})

authRouter.post(
  '/change-password',
  requireUser,
  authRateLimiter,
  validateBody(changePasswordSchema),
  async (req, res) => {
    const result = await authService.changePassword(
      req.authUser!.id,
      req.body,
      req.headers['user-agent'],
    )
    setAuthCookies(res, result.accessToken, result.refreshToken)
    res.status(200).json({ ok: true, ...result })
  },
)

authRouter.post('/claim-guest', requireUser, validateBody(claimGuestSchema), async (req, res) => {
  const data = await authService.claimGuestParticipations(req.authUser!.id, req.body.guestTokens)
  res.status(200).json(data)
})
