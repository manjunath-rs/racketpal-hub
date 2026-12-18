import express from 'express'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { errorHandler } from '../src/middleware/errorHandler.js'
import { AppError } from '../src/utils/errors.js'

describe('Express 5 API core', () => {
  const app = createApp()

  it('GET /api/v1/health returns ok status', async () => {
    const res = await request(app).get('/api/v1/health?db=false')
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'racketpal-api',
      version: 'v1',
      db: 'skipped',
    })
  })

  it('returns standardized 404 JSON envelope for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/v1/does-not-exist not found',
        details: null,
      },
    })
  })

  it('forwards rejected async Express 5 errors cleanly to errorHandler', async () => {
    const testApp = express()
    testApp.get('/boom', async () => {
      throw new AppError(409, 'COURT_SLOTS_IN_USE', 'Confirmed players exceed new court cap')
    })
    testApp.use(errorHandler)

    const res = await request(testApp).get('/boom')
    expect(res.status).toBe(409)
    expect(res.body).toEqual({
      error: {
        code: 'COURT_SLOTS_IN_USE',
        message: 'Confirmed players exceed new court cap',
        details: null,
      },
    })
  })
})
