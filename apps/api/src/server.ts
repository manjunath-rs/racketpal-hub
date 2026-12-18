import { createApp } from './app.js'
import { env } from './config/env.js'
import { pool } from './db/index.js'

const app = createApp()

const server = app.listen(env.API_PORT, () => {
  console.log(`[racketpal-api] Express 5 listening on http://localhost:${env.API_PORT}/api/v1`)
})

async function shutdown(signal: string) {
  console.log(`[racketpal-api] Received ${signal}, shutting down...`)
  server.close(async () => {
    await pool.end()
    process.exit(0)
  })
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
