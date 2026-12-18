import { Router } from 'express'
import { checkDbConnection } from '../db/index.js'

export const healthRouter = Router()

healthRouter.get('/health', async (req, res) => {
  const skipDb = req.query.db === 'false'
  const dbStatus = skipDb ? 'skipped' : await checkDbConnection()

  res.status(200).json({
    status: 'ok',
    service: 'racketpal-api',
    version: 'v1',
    db: dbStatus,
    timestamp: new Date().toISOString(),
  })
})
