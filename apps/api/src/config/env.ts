import 'dotenv/config'
import { z } from 'zod'

const DEV_ACCESS_SECRET = 'dev-only-access-secret-change-me-32ch'

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().positive().default(4000),
    CORS_ORIGINS: z.string().default('http://localhost:3000'),
    APP_WEB_URL: z.string().url().default('http://localhost:3000'),
    DATABASE_URL: z
      .string()
      .min(1)
      .default('postgres://postgres:postgres@localhost:5432/racketpal'),
    JWT_ACCESS_SECRET: z.string().min(16).default(DEV_ACCESS_SECRET),
    JWT_REFRESH_SECRET: z.string().optional().default(''),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(30),
    COOKIE_DOMAIN: z.string().optional().default(''),
    COOKIE_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    GOOGLE_CLIENT_ID: z.string().optional().default(''),
    BOOTSTRAP_ADMIN_EMAIL: z.string().optional().default(''),
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    LOCAL_UPLOAD_DIR: z.string().default('./.data/uploads'),
    VAPID_PUBLIC_KEY: z.string().optional().default(''),
    VAPID_PRIVATE_KEY: z.string().optional().default(''),
    VAPID_SUBJECT: z.string().optional().default('mailto:admin@racketpalhub.com'),
    ENABLE_IN_PROCESS_CRON: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    CRON_SECRET: z.string().optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (data.JWT_ACCESS_SECRET === DEV_ACCESS_SECRET || data.JWT_ACCESS_SECRET.length < 32) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET must be a strong secret (>= 32 chars) in production',
        })
      }
    }
  })

export const env = envSchema.parse(process.env)

export const allowedCorsOrigins = env.CORS_ORIGINS.split(',')
  .map((o) => o.trim())
  .filter(Boolean)

export function parseDurationMs(value: string, fallbackMs: number): number {
  const match = value.trim().match(/^(\d+)\s*(ms|s|m|h|d)?$/i)
  if (!match) return fallbackMs
  const amount = Number(match[1])
  const unit = (match[2] ?? 's').toLowerCase()
  const multipliers: Record<string, number> = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  }
  const mult = multipliers[unit]
  return mult && Number.isFinite(amount) && amount > 0 ? amount * mult : fallbackMs
}
