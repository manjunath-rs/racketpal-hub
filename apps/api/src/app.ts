import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { allowedCorsOrigins, env } from './config/env.js'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import { v1Router } from './routes/index.js'
import { AppError } from './utils/errors.js'

export function createApp() {
  const app = express()

  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1)
  }

  const devLocalOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/

  app.use(helmet())
  app.use(
    cors({
      origin(origin, callback) {
        // Allow native mobile clients / curl (no Origin header), allowlisted web origins,
        // and any localhost/127.0.0.1 port during local development (e.g. when Nuxt uses :3001)
        if (
          !origin ||
          allowedCorsOrigins.includes(origin) ||
          (env.NODE_ENV === 'development' && devLocalOriginPattern.test(origin))
        ) {
          callback(null, true)
          return
        }
        callback(new AppError(403, 'FORBIDDEN', `Origin ${origin} not allowed by CORS`))
      },
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())

  app.use('/api/v1', v1Router)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
