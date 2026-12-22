import { createApp } from './app.js'
import { env } from './config/env.js'
import { pool } from './db/index.js'

const app = createApp()

const server = app.listen(env.API_PORT, () => {
  console.log(`[racketpal-api] Express 5 listening on http://localhost:${env.API_PORT}/api/v1`)
})

let shuttingDown = false
async function shutdown(signal: string) {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`[racketpal-api] Received ${signal}, shutting down...`)
  const forceTimer = setTimeout(() => {
    console.error('[racketpal-api] Forced shutdown after timeout')
    process.exit(1)
  }, 10_000)
  forceTimer.unref()

  server.close(async () => {
    try {
      await pool.end()
    } finally {
      clearTimeout(forceTimer)
      process.exit(0)
    }
  })
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('unhandledRejection', (reason) => {
  console.error('[racketpal-api] Unhandled promise rejection:', reason)
})
