import type { NextFunction, Request, Response } from 'express'
import { z, type ZodType } from 'zod'
import { AppError } from '../utils/errors.js'

export function validateBody<T extends ZodType>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      return next(
        new AppError(422, 'VALIDATION_ERROR', 'Invalid request body', z.flattenError(result.error)),
      )
    }
    req.body = result.data
    next()
  }
}

export function validateQuery<T extends ZodType>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.query)
    if (!result.success) {
      return next(
        new AppError(
          422,
          'VALIDATION_ERROR',
          'Invalid query parameters',
          z.flattenError(result.error),
        ),
      )
    }
    res.locals.validatedQuery = result.data
    next()
  }
}

export function validateParams<T extends ZodType>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.params)
    if (!result.success) {
      return next(
        new AppError(
          422,
          'VALIDATION_ERROR',
          'Invalid route parameters',
          z.flattenError(result.error),
        ),
      )
    }
    res.locals.validatedParams = result.data
    next()
  }
}
