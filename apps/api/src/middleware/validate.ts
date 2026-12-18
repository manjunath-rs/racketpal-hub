import type { NextFunction, Request, Response } from 'express'
import type { ZodTypeAny } from 'zod'
import { AppError } from '../utils/errors.js'

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      return next(
        new AppError(422, 'VALIDATION_ERROR', 'Invalid request body', result.error.flatten()),
      )
    }
    req.body = result.data
    next()
  }
}

export function validateQuery<T extends ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.query)
    if (!result.success) {
      return next(
        new AppError(422, 'VALIDATION_ERROR', 'Invalid query parameters', result.error.flatten()),
      )
    }
    res.locals.validatedQuery = result.data
    next()
  }
}

export function validateParams<T extends ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.params)
    if (!result.success) {
      return next(
        new AppError(422, 'VALIDATION_ERROR', 'Invalid route parameters', result.error.flatten()),
      )
    }
    res.locals.validatedParams = result.data
    next()
  }
}
