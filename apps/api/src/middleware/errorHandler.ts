import type { NextFunction, Request, Response } from 'express'
import { z, ZodError } from 'zod'
import { env } from '../config/env.js'
import { AppError } from '../utils/errors.js'

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`))
}

function extractPgCode(err: unknown): string | null {
  if (typeof err !== 'object' || err === null) return null
  const direct = (err as { code?: unknown }).code
  if (typeof direct === 'string') return direct
  const cause = (err as { cause?: { code?: unknown } }).cause
  if (typeof cause?.code === 'string') return cause.code
  return null
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    })
    return
  }

  if (err instanceof ZodError) {
    res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: z.flattenError(err),
      },
    })
    return
  }

  const pgCode = extractPgCode(err)
  if (pgCode === '22P02') {
    res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Invalid identifier format',
        details: null,
      },
    })
    return
  }
  if (pgCode === '23503') {
    res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Referenced record does not exist',
        details: null,
      },
    })
    return
  }
  if (pgCode === '23505') {
    res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'A record with these details already exists',
        details: null,
      },
    })
    return
  }

  if (env.NODE_ENV !== 'test') {
    console.error('[racketpal-api] Unhandled error:', err)
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred',
      details: null,
    },
  })
}
