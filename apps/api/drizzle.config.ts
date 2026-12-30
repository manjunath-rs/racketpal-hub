import 'dotenv/config'
import { defineConfig } from 'drizzle-kit'

const rawUrl = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/racketpal'
const isLocalDb = rawUrl.includes('localhost') || rawUrl.includes('127.0.0.1')

function buildDbCredentials() {
  if (isLocalDb) {
    return { url: rawUrl }
  }
  const parsed = new URL(rawUrl)
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 5432,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, '') || 'postgres',
    ssl: { rejectUnauthorized: false },
  }
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: buildDbCredentials(),
})
