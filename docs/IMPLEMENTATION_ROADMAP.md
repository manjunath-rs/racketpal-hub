# Implementation Roadmap, Setup & Testing Plan — RacketPal

This guide breaks down building the **RacketPal monorepo** (`apps/api` Express 5 + `apps/web` Nuxt 4 + `packages/shared`) into 6 sequential phases, complete with environment variables, verification tests, and deployment steps.

---

## 1. Environment Variables Specification

### 1.1 Backend API (`apps/api/.env.example`)
```dotenv
# --- Express API Server ---
NODE_ENV="development"
API_PORT=4000
CORS_ORIGINS="http://localhost:3000"
APP_WEB_URL="http://localhost:3000"

# --- PostgreSQL Database ---
DATABASE_URL="postgres://postgres:postgres@localhost:5432/racketpal"

# --- JWT Auth (Web Cookies + Mobile Bearer Tokens) ---
JWT_ACCESS_SECRET="replace-with-32-plus-char-random-access-secret"
JWT_REFRESH_SECRET="replace-with-32-plus-char-random-refresh-secret"
JWT_ACCESS_EXPIRES_IN="15m"
JWT_REFRESH_EXPIRES_DAYS=30
COOKIE_DOMAIN=""
COOKIE_SECURE="false"

# --- OAuth (Optional Google Login for Web & Mobile) ---
GOOGLE_CLIENT_ID=""

# --- Receipt Storage ('local' or 's3') ---
STORAGE_DRIVER="local"
LOCAL_UPLOAD_DIR="./.data/uploads"
S3_ENDPOINT=""
S3_BUCKET=""
S3_REGION="auto"
S3_ACCESS_KEY_ID=""
S3_SECRET_ACCESS_KEY=""

# --- Web Push (VAPID) ---
VAPID_PUBLIC_KEY=""
VAPID_PRIVATE_KEY=""
VAPID_SUBJECT="mailto:admin@racketpal.app"

# --- Recurring Cron Scheduler ---
ENABLE_IN_PROCESS_CRON="true"
CRON_SECRET="replace-with-random-cron-token"
```

### 1.2 Nuxt 4 Web App (`apps/web/.env.example`)
```dotenv
NUXT_PUBLIC_APP_URL="http://localhost:3000"
NUXT_PUBLIC_API_BASE_URL="http://localhost:4000/api/v1"
NUXT_PUBLIC_VAPID_PUBLIC_KEY=""
NUXT_PUBLIC_GOOGLE_CLIENT_ID=""
```

---

## 2. Six-Phase Build Roadmap

### Phase 1: Monorepo Scaffold, Express 5 Core, Database & Tooling
- [ ] Create `pnpm-workspace.yaml` (`apps/*`, `packages/*`) and root `package.json` with `dev`, `build`, `test`, and `typecheck` scripts while keeping `docs/` intact.
- [ ] Scaffold `packages/shared` (`@racketpal/shared`) with Zod schemas (`zod`), TypeScript types, `pricing.ts`, and `whatsapp.ts`.
- [ ] Scaffold `apps/api`:
  - Core: `express` (v5), `cors`, `helmet`, `cookie-parser`, `express-rate-limit`, `dotenv`, `zod`, `tsx`
  - Database: `drizzle-orm`, `pg`, `drizzle-kit`, `@types/pg`
  - Auth & Uploads: `jsonwebtoken`, `bcryptjs` (or Node `crypto.scrypt`), `multer`, `file-type` (magic-byte MIME check), `google-auth-library`
  - Jobs & Push: `node-cron`, `web-push`, `@aws-sdk/client-s3` (for S3/R2 prod storage)
  - Testing: `vitest`, `supertest`, `@types/supertest`
- [ ] Configure `apps/api/drizzle.config.ts`, `apps/api/src/db/index.ts`, and `apps/api/src/db/schema.ts` per [DATABASE.md](./DATABASE.md).
- [ ] Spin up local PostgreSQL (`docker-compose.yml` with `postgres:16-alpine`) and run `pnpm --filter api db:generate` + `pnpm --filter api db:migrate`.
- [ ] Scaffold `apps/web` (Nuxt 4 `app/` directory, Tailwind CSS, `lucide-vue-next`, `useApi.ts` composable pointing to `NUXT_PUBLIC_API_BASE_URL`).
- [ ] Write & pass Vitest unit tests in `packages/shared/tests/` for `pricing.ts` and `whatsapp.ts`.

### Phase 2: Dual Auth (Web + Mobile), Profile, Friend Groups & Saved Courts Directory
- [ ] Implement `/api/v1/auth/*` in `apps/api`: register, login, Google ID token verification, rotating refresh (`/refresh`), `/logout`, `/logout-all`, `/me`, `/claim-guest`.
- [ ] Build `apps/api/src/middleware/auth.ts` supporting both HTTP-only cookies (`rp_access`) and `Authorization: Bearer <jwt>`, plus `X-Guest-Token`, and RBAC guards (`requireGroupAdmin`, `requireSessionAdmin`).
- [ ] Build Nuxt `/login`, `/register`, and `/settings` (with default Organizer UPI ID & payment note).
- [ ] Implement `/api/v1/groups/*` and group roster management (`/groups`, `/groups/[id]`, `/groups/join/[code]`).
- [ ] Implement `/api/v1/courts/*` and `apps/api/src/services/court.service.ts` for reusable saved courts (name, address, Maps URL, surface type, hourly rate, default players/court).
- [ ] Build `/courts` directory page and Saved Courts tab inside `/groups/[id]`.

### Phase 3: Sessions, Public Invite Links, Fixed-Cap Waitlist & Multi-Court Expansion
- [ ] Implement `/api/v1/sessions/*` (with `courts[]` attachment on create) and `/api/v1/invites/:token`.
- [ ] Build `apps/api/src/services/rsvp.service.ts` with PostgreSQL `SELECT ... FOR UPDATE` row locking:
  - Confirmed (`going`) up to `max_players`.
  - Automatic `waitlist` assignment with contiguous FIFO `waitlist_position`.
  - Automatic FIFO promotion when a `going` player cancels or `max_players` increases.
- [ ] Implement `/api/v1/sessions/:id/courts/*` (`+ Add Court` transactional expansion: insert `session_courts` snapshot, update `total_court_cost_minor`, increment `max_players`, auto-promote waitlisted players in FIFO order, enforce `409 COURT_SLOTS_IN_USE` on removal).
- [ ] Support guest quick-RSVP (`X-Guest-Token`) + `/api/v1/auth/claim-guest` account linking.
- [ ] Build `/sessions/new` (Saved Court picker + inline "Save court for reuse"), SSR `/invite/[token]` (with WhatsApp Open Graph tags fetched server-side from Express), and Booked Courts (`+ Add Court` drawer + smart waitlist banner), Roster, and Waitlist panels on `/sessions/[id]`.

### Phase 4: Custom Pricing & Manual Payment Proof Confirmation Loop
- [ ] Build `apps/api/src/middleware/upload.ts` (`multer` + magic-byte validation, ≤ 5 MB) and `apps/api/src/utils/storage.ts` (local disk + S3/R2 adapter) powering `POST /api/v1/uploads/receipt` and authenticated `GET /api/v1/receipts/:submissionId`.
- [ ] Implement `apps/api/src/services/pricing.service.ts` and `PATCH /api/v1/sessions/:id/participants/:participantId/amount` for custom per-player overrides & shuttlecock/guest adjustments.
- [ ] Implement `apps/api/src/services/payment.service.ts` and endpoints:
  - `POST /api/v1/sessions/:id/payments` ("I Paid" confirmation + receipt + ref ID)
  - `POST /api/v1/payments/:submissionId/approve`
  - `POST /api/v1/payments/:submissionId/reject` (with required reason)
  - `POST /api/v1/sessions/:id/participants/:participantId/mark-paid` & `/waive`
  - Handle paid player cancellation -> automatic `refund_due` transition.
- [ ] Build mobile-first UI components in `apps/web`: `PlayerPaymentCard`, `SubmitPaymentDrawer`, `ApprovalQueue`, `ReceiptLightbox`, and `EditAmountModal`.

### Phase 5: In-App Notifications, WhatsApp Share & Web/Mobile Push
- [ ] Implement `apps/api/src/services/notification.service.ts` and `/api/v1/notifications/*` + `/notifications` inbox page with header unread badge.
- [ ] Wire `useWhatsAppShare.ts` using `@racketpal/shared` templates (Invite share with Maps link, "I Paid" ping to creator, Unpaid payment reminder, Copy-to-Clipboard fallback).
- [ ] Add `apps/web/public/manifest.webmanifest`, `apps/web/public/sw.js`, `apps/api/src/utils/push.ts` (VAPID Web Push + `mobile_push_tokens` hook), and `/api/v1/push/*` endpoints.
- [ ] Add Web Push permission opt-in banner + iOS Add-to-Home-Screen helper in `/settings` and post-RSVP banner.

### Phase 6: Recurring Weekly Sessions, Testing & Production Launch
- [ ] Implement `/api/v1/groups/:id/schedules/*` and `apps/api/src/services/recurring.service.ts`.
- [ ] Wire daily `node-cron` job (`apps/api/src/jobs/recurring.job.ts`) and `/api/v1/internal/cron/recurring` endpoint.
- [ ] Write & run full Vitest unit tests, Supertest API/concurrency integration suite, and Playwright E2E suite.
- [ ] Deploy production stack: Express API (Render / Railway / Fly.io / VPS), Nuxt Web (Vercel / Cloudflare / VPS), Managed PostgreSQL (Supabase / Neon), private S3/R2 receipt bucket, and VAPID keys.

---

## 3. Automated Testing & Verification Strategy

### Unit Tests (`packages/shared/tests/` — Vitest)
- `pricing.spec.ts`:
  - Fixed per-player fee with custom discount (`-₹50`) and surcharge (`+₹50`).
  - Equal split with indivisible totals (e.g., `₹1000 / 3 = ₹334` ceiling to major unit).
  - Equal split combined with absolute `custom_amount_minor` override (e.g., 1 player pinned at `₹0`, remaining pool split among others).
  - Waitlisted / `maybe` / `declined` players always compute `0`.
- `whatsapp.spec.ts`:
  - Properly encodes emojis, currency symbols, Maps links, UPI IDs, and URLs in `wa.me` deep links.

### Express API & Concurrency Integration Tests (`apps/api/tests/` — Supertest + Vitest + Test Postgres)
- **Dual Auth test**: Verify identical protected endpoints work with BOTH HTTP-only cookies (web) and `Authorization: Bearer <accessToken>` (mobile), and verify refresh token rotation revokes reused tokens.
- **Race condition test**: Fire 5 concurrent `POST /api/v1/sessions/:id/rsvp` (`going`) requests against a session with `max_players = 2` using `Promise.all` -> assert **exactly 2** are `going` and **3** are `waitlist` with unique positions `1, 2, 3`.
- **FIFO Waitlist Promotion test**: Cancel 1 `going` player -> assert waitlist `#1` becomes `going`, `#2` shifts to `#1`, `#3` shifts to `#2`, and notifications are created.
- **Multi-Court Expansion (`+ Add Court`) test**: On a `full` 6/6 session with 3 waitlisted players, call `POST /api/v1/sessions/:id/courts` with `addedPlayerSlots = 4`, `expandMaxPlayers = true` -> assert `max_players = 10`, all 3 waitlisted players are promoted to `going` in FIFO order, `status = 'open'`, `total_court_cost_minor` sums both courts, and equal-split fees recalculate accurately.
- **Court Removal Guardrail test**: Call `DELETE /api/v1/sessions/:id/courts/:sessionCourtId?reduceMaxPlayers=true` when 8 players are `going` and removing the court would drop `max_players` to 6 -> assert `409 COURT_SLOTS_IN_USE`.
- **Court Snapshot Immutability test**: Edit a saved court's `hourly_rate_minor` -> assert existing `session_courts.court_cost_minor` remains unchanged.
- **Payment Confirmation lifecycle test**: Submit proof -> reject with reason -> verify player can resubmit -> approve -> verify participant is `paid` and audit log keeps both submissions.
- **Receipt privacy test**: Assert an unrelated user receives `403 Forbidden` on `GET /api/v1/receipts/:submissionId`.
- **Recurring idempotency test**: Run `generateUpcomingSessions()` twice on the same day -> assert only 1 session is created.

### End-to-End Tests (`apps/web/tests/e2e/` — Playwright)
1. **Organizer creates group, saves a court & creates a session** -> copies invite link.
2. **Friends fill slots + overflow friends enter waitlist** -> organizer clicks **"+ Add Court"** -> verifies waitlisted friends auto-promote and per-player split updates; confirmed player cancels -> next waitlisted friend auto-promotes.
3. **Friend submits "I Paid" with sample PNG receipt** -> Organizer opens Approval Queue -> inspects receipt -> clicks **Approve** -> Friend's page shows `✓ Paid`.
4. **Organizer applies `-₹50` shuttlecock discount** -> verifies updated amount due.

---

## 4. Production Deployment Checklist

- [ ] Strong `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (≥ 32 random chars each), and `CRON_SECRET`.
- [ ] `CORS_ORIGINS` locked strictly to production web domain(s) with `COOKIE_SECURE="true"`.
- [ ] PostgreSQL SSL enabled (`?sslmode=require`) and automated daily backups.
- [ ] `STORAGE_DRIVER=s3` configured with **private** bucket (no public ACLs on receipts).
- [ ] HTTPS enforced on both API and Web domains (mandatory for Secure cookies, Service Worker, and Web Push APIs).
- [ ] VAPID keys configured and verified on Chrome, Android, and iOS PWA (Add to Home Screen).
- [ ] Daily cron job active (`node-cron` on persistent Express server, or external cron hitting `POST /api/v1/internal/cron/recurring`).
