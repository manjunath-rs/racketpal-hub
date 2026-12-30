import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { env } from '../config/env.js'
import * as schema from './schema.js'

function buildPoolConfig(rawUrl: string) {
  const isLocalDb = rawUrl.includes('localhost') || rawUrl.includes('127.0.0.1')
  if (isLocalDb) {
    return { connectionString: rawUrl }
  }

  // Strip sslmode from query string so pg-connection-string doesn't force verify-full
  // over Supabase/Neon pooler certificate chains, and configure SSL explicitly.
  let normalizedUrl = rawUrl
  try {
    const parsed = new URL(rawUrl)
    parsed.searchParams.delete('sslmode')
    parsed.searchParams.delete('uselibpqcompat')
    normalizedUrl = parsed.toString()
  } catch {
    // keep rawUrl if not a standard URL
  }

  return {
    connectionString: normalizedUrl,
    ssl: { rejectUnauthorized: false },
  }
}

export const pool = new Pool({
  ...buildPoolConfig(env.DATABASE_URL),
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
})

export const db = drizzle(pool, { schema })

export async function checkDbConnection(): Promise<'up' | 'down'> {
  try {
    await pool.query('SELECT 1')
    return 'up'
  } catch {
    return 'down'
  }
}

export * from './schema.js'
