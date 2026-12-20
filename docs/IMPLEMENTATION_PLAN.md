# RacketPal — Approved Implementation Plan & Master Checklist

This document captures the approved architectural decisions, feature scope, documentation structure, and the **Master Implementation Checklist** for building **RacketPal**.

---

## 1. Goal

Design and build **RacketPal**, a decoupled **Express 5 REST API + Nuxt 4 Web App** (mobile-ready monorepo) that enables badminton organizers to:
1. Create reusable friend groups, save reusable badminton courts/venues, and schedule one-off or recurring weekly badminton sessions for a selected date.
2. Invite friends via shareable links (copy / WhatsApp) and track RSVPs (`Going`, `Maybe`, `Can't Make It`).
3. Enforce a fixed player limit (`max_players`), automatically place overflow players onto a numbered FIFO **waitlist**, and dynamically **"+ Add Court"** on active sessions to expand capacity and auto-promote waitlisted players.
4. Split session costs (fixed per-player fee or equal split of total booked court + shuttlecock fees) while supporting custom per-player overrides/discounts.
5. Track manual payment details where invited friends pay externally (UPI / Bank Transfer / Cash), submit payment confirmation with optional receipt proof & reference ID, and notify the group creator to **Approve** or **Reject** the payment.
6. Reuse the exact same versioned **`/api/v1/*`** Express backend and `@racketpal/shared` package for a future native **mobile app**.

---

## 2. Approved Technical Decisions

| Area | Decision | Notes |
| :--- | :--- | :--- |
| **Monorepo** | `npm workspaces` (`packages/shared`, `apps/api`, `apps/web`) | Cleanly decouples backend for both Nuxt Web & future Mobile App (`apps/mobile`) |
| **Backend API** | Standalone **Express 5 + TypeScript** (`/api/v1/*`) | Native async error forwarding, `helmet`, `cors`, `express-rate-limit`, `multer`, `node-cron` |
| **Web Frontend** | **Nuxt 4** (`apps/web/app/`) + Vue 3 + Tailwind CSS | Mobile-first UI + SSR Open Graph previews on `/invite/[token]` |
| **Database & ORM** | PostgreSQL 16 + Drizzle ORM (`apps/api/src/db/schema.ts`) | Works identically with local Docker Postgres, Supabase, or Neon |
| **Money Representation** | Integer minor units (`*_minor`, e.g., paise / cents) | Prevents floating-point rounding drift across API, web, and mobile |
| **Courts Management** | Saved Courts Directory (`courts`) + Session Bookings (`session_courts`) | Snapshot + reference pattern preserves historical ledgers; `409 COURT_SLOTS_IN_USE` removal guardrail |
| **Authentication** | Dual-Mode **JWT Access (15m) + Rotating Refresh Token (30d)** + Guest Tokens | HTTP-only cookies for Web, `Authorization: Bearer` for Mobile, `X-Guest-Token` for Guests; hashed in `refresh_tokens` |
| **Waitlist Policy** | Automatic FIFO promotion + organizer manual override | Transactional row-level locking (`SELECT ... FOR UPDATE`) prevents overbooking race conditions |
| **Payment Proof** | Manual payment + optional receipt image upload (max 5 MB) + optional Ref ID | Private storage adapter (local disk in dev, S3/R2/Supabase Storage in prod) |
| **Notifications** | In-App feed + Web Push (VAPID) + Mobile Push Ready (`mobile_push_tokens`) + WhatsApp share | Unified dispatcher in Express supports both browsers and future Expo/FCM mobile clients |

---

## 3. Blueprint Deliverables (`docs/`)

All specification files live inside `racketpal/docs/`:

1. `docs/README.md` — Documentation index & stack summary
2. `docs/AGENTS.md` — AI coding-agent playbook (monorepo rules, Express 5 guardrails, invariants, commands)
3. `docs/IMPLEMENTATION_PLAN.md` — This approved plan record & Master Implementation Checklist
4. `docs/PRD.md` — Detailed product requirements (`FR-01`–`FR-08`), business rules, and edge cases
5. `docs/USER_FLOWS.md` — RSVP/waitlist, `+ Add Court`, & payment state/sequence diagrams and UI wireframes
6. `docs/ARCHITECTURE.md` — Monorepo layout (`apps/api`, `apps/web`, `packages/shared`), dual auth, RBAC, storage, and concurrency
7. `docs/DATABASE.md` — PostgreSQL ERD, Drizzle ORM schema (`courts`, `session_courts`, `refresh_tokens`, `mobile_push_tokens`), indexes, and transactional queries
8. `docs/API.md` — Complete Express 5 `/api/v1/*` REST API contracts, Zod validation rules, and error standards
9. `docs/NOTIFICATIONS_AND_PUSH.md` — Event matrix, Web + Mobile Push dispatcher, and WhatsApp share templates
10. `docs/IMPLEMENTATION_ROADMAP.md` — 6-phase build guide, split `.env` templates, Supertest/Vitest/Playwright tests, and deployment checklist

---

## 4. Master Implementation Checklist

Use this checklist to track progress from blueprint to production deployment. Check off each item (`[x]`) only after its verification or tests pass.

### Phase 0: Specification & Blueprint Docs (`docs/`)
- [x] Product Requirements (`docs/PRD.md`) including Saved Courts & Multi-Court Expansion (`FR-08`)
- [x] User Flows, State Machines & Wireframes (`docs/USER_FLOWS.md`)
- [x] Express 5 + Nuxt 4 Monorepo Architecture & RBAC (`docs/ARCHITECTURE.md`)
- [x] PostgreSQL + Drizzle Schema & ERD (`docs/DATABASE.md`) incl. `refresh_tokens` & `mobile_push_tokens`
- [x] Express 5 `/api/v1/*` REST API Contracts (`docs/API.md`)
- [x] Notifications, WhatsApp Templates & Web/Mobile Push Spec (`docs/NOTIFICATIONS_AND_PUSH.md`)
- [x] Build Roadmap & Test Strategy (`docs/IMPLEMENTATION_ROADMAP.md`)
- [x] AI Coding Agent Playbook (`docs/AGENTS.md`)

### Phase 1: Monorepo Scaffold, Express 5 Core, Database & Shared Pricing Engine
- [x] Initialize root `package.json` (`npm workspaces`: `packages/*`, `apps/*`), `tsconfig.base.json`, and `docker-compose.yml` while preserving `docs/`
- [x] Scaffold `packages/shared` (`@racketpal/shared`): Zod schemas (auth, group, court, session, rsvp, payment), TypeScript types, `pricing.ts`, `whatsapp.ts`
- [x] Scaffold `apps/api`: Express 5 + TypeScript, `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, Zod validation middleware, `AppError` + 4-arity `errorHandler`, `GET /api/v1/health`
- [x] Configure Drizzle ORM (`apps/api/drizzle.config.ts`, `apps/api/src/db/index.ts`, `apps/api/src/db/schema.ts`) + generate initial SQL migration (`apps/api/drizzle/0000_*.sql`)
- [x] Set local `DATABASE_URL` in `apps/api/.env` and run `npm run db:migrate` against PostgreSQL
- [x] Scaffold `apps/web`: Nuxt 4 (`app/` directory), Tailwind CSS v4, typed `useApi.ts` client pointing to `NUXT_PUBLIC_API_BASE_URL`
- [x] Write & pass Vitest unit tests (`@racketpal/shared`) and Supertest API core tests (`apps/api`)

### Phase 2: Dual Auth (Web + Mobile), Profile, Friend Groups & Saved Courts Directory
- [x] Implement Express JWT Access + Rotating Refresh Token auth (`apps/api/src/services/auth.service.ts` & `/api/v1/auth/*` incl. `/refresh`, `/logout-all`, `/google`, `/me`, `/claim-guest`)
- [x] Implement Express auth & RBAC middleware (`requireUser`, `resolveParticipantActor`, `requireGroupMember`, `requireGroupAdmin`, `requireSessionAdmin`)
- [x] Build Nuxt `/login`, `/register`, and `/settings` (default Organizer UPI ID & payment instructions) with auto-refresh in `useApi.ts`
- [x] Implement Groups & Saved Roster APIs (`/api/v1/groups/*`) and Nuxt UI (`/groups`, `/groups/[id]`, `/groups/join/[code]`)
- [x] Implement Saved Courts Directory APIs (`/api/v1/courts/*`) & `apps/api/src/services/court.service.ts`
- [x] Build `/courts` directory page and Saved Courts tab inside `/groups/[id]` (name, address, Maps URL, surface type, hourly rate, default players/court)

### Phase 3: Sessions, Invite Links, Fixed-Cap Waitlist & `+ Add Court`
- [x] Implement Session creation & retrieval APIs (`/api/v1/sessions/*` with `courts[]` attachment) and public `/api/v1/invites/:token`
- [x] Build `apps/api/src/services/rsvp.service.ts` with PostgreSQL `SELECT ... FOR UPDATE` row locking and FIFO waitlist auto-promotion
- [x] Implement guest quick-RSVP (`X-Guest-Token`) and account claim flow
- [x] Implement Multi-Court Session APIs (`/api/v1/sessions/:id/courts/*`): `+ Add Court` transactional slot expansion, cost sum update, FIFO waitlist auto-promotion, and `409 COURT_SLOTS_IN_USE` removal guardrail
- [x] Build `/sessions/new` (Saved Court picker + inline "Save court for reuse") and SSR `/invite/[token]` (fetching `/api/v1/invites/:token` server-side for WhatsApp Open Graph tags)
- [x] Build `/sessions/[id]` Booked Courts panel (`+ Add Court` drawer + smart waitlist banner), RSVP bar, Confirmed Roster, and Waitlist queue
- [x] Write & pass Supertest + Vitest tests (`rsvp.unit.spec.ts` + PostgreSQL concurrency suite `phase3.integration.spec.ts`: 5 parallel RSVPs on 2 slots, FIFO promotion, `+ Add Court` expansion, `409` removal guardrail)

### Phase 4: Custom Amounts & Manual Payment Confirmation Loop
- [ ] Build `apps/api/src/middleware/upload.ts` (`multer` memoryStorage + magic-byte MIME check, ≤ 5 MB) and `apps/api/src/utils/storage.ts` (local disk + S3/R2 adapter)
- [ ] Implement private receipt upload (`POST /api/v1/uploads/receipt`) and authenticated download (`GET /api/v1/receipts/:submissionId`)
- [ ] Implement custom per-player amount & discount API (`PATCH /api/v1/sessions/:id/participants/:pid/amount`)
- [ ] Implement `apps/api/src/services/payment.service.ts` & endpoints: `POST /api/v1/sessions/:id/payments`, `/approve`, `/reject`, `/mark-paid`, `/waive`, and automatic `paid -> refund_due` on cancellation
- [ ] Build mobile-first payment UI: `PlayerPaymentCard` (Copy UPI + `upi://` link), `SubmitPaymentDrawer`, `ApprovalQueue`, `ReceiptLightbox`, and `EditAmountModal`
- [ ] Write & pass Supertest + Vitest tests for payment proof lifecycle, duplicate-pending guard (`409`), and receipt privacy (`403`)

### Phase 5: In-App Notifications, WhatsApp Share & Web/Mobile Push
- [ ] Implement `apps/api/src/services/notification.service.ts` and `/api/v1/notifications/*` endpoints
- [ ] Build `/notifications` inbox page and header unread badge in `apps/web`
- [ ] Implement `useWhatsAppShare.ts` using `@racketpal/shared` templates (multi-court Invite with Maps link, "I Paid" ping to creator, Unpaid reminder, Copy fallback)
- [ ] Configure `apps/web/public/manifest.webmanifest`, `apps/web/public/sw.js`, `apps/api/src/utils/push.ts` (`web-push` VAPID + `410` cleanup), and `/api/v1/push/*` (including `/mobile-token` ready for Expo/FCM)
- [ ] Add Web Push opt-in banner and iOS Add-to-Home-Screen helper in `/settings`

### Phase 6: Recurring Weekly Sessions, E2E Verification & Launch
- [ ] Implement `/api/v1/groups/:id/schedules/*` (with optional `court_id` & `court_count`) and `apps/api/src/services/recurring.service.ts`
- [ ] Wire daily `node-cron` job (`apps/api/src/jobs/recurring.job.ts`) and `/api/v1/internal/cron/recurring` endpoint
- [ ] Write & pass Playwright E2E suite (Saved Court -> Session -> Waitlist -> `+ Add Court` Promotion -> Receipt Upload -> Creator Approval -> Custom Discount)
- [ ] Run `npm run typecheck`, `npm test`, `npm run test:e2e -w apps/web`, and `npm run build` cleanly
- [ ] Deploy production stack (Express API service + Nuxt Web app + Managed PostgreSQL + Private S3/R2 bucket + HTTPS + VAPID keys)
