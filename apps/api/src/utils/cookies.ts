import type { CookieOptions, Response } from 'express'
import { env, parseDurationMs } from '../config/env.js'

export const ACCESS_COOKIE_NAME = 'rp_access'
export const REFRESH_COOKIE_NAME = 'rp_refresh'

function baseCookieOptions(): CookieOptions {
  const opts: CookieOptions = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
  }
  if (env.COOKIE_DOMAIN) {
    opts.domain = env.COOKIE_DOMAIN
  }
  return opts
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  const base = baseCookieOptions()
  const accessMaxAge = parseDurationMs(env.JWT_ACCESS_EXPIRES_IN, 15 * 60 * 1000)
  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    ...base,
    maxAge: accessMaxAge,
  })
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...base,
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  })
}

export function setGuestCookie(res: Response, sessionId: string, guestToken: string) {
  const base = baseCookieOptions()
  res.cookie(`rp_guest_${sessionId}`, guestToken, {
    ...base,
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
  })
}

export function clearAuthCookies(res: Response) {
  const base = baseCookieOptions()
  res.clearCookie(ACCESS_COOKIE_NAME, base)
  res.clearCookie(REFRESH_COOKIE_NAME, base)
}
