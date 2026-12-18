# System Architecture — RacketPal (Express 5 API + Nuxt 4 Web + Mobile Ready)

## 1. High-Level Architecture

RacketPal uses a **decoupled API-first architecture** inside an **npm workspaces monorepo**:
- **`apps/api`**: Standalone **Express 5 + TypeScript** REST API (`/api/v1/*`) backed by **PostgreSQL 16 + Drizzle ORM**.
- **`apps/web`**: **Nuxt 4** (Vue 3 + Tailwind CSS) mobile-first web application consuming `/api/v1/*`, with SSR for rich WhatsApp Open Graph link previews on `/invite/[token]`.
- **`apps/mobile`** *(Future v2)*: Native mobile app (Expo / React Native or Flutter) consuming the exact same `/api/v1/*` API and `@racketpal/shared` contracts.
- **`packages/shared`**: Workspace package (`@racketpal/shared`) holding Zod schemas, TypeScript types, deterministic minor-unit pricing math (`pricing.ts`), and WhatsApp formatters (`whatsapp.ts`).

```mermaid
flowchart LR
    subgraph Clients["Clients (Web + Future Mobile)"]
        WEB["Nuxt 4 Web App (apps/web)"]
        SW["Web Service Worker (public/sw.js)"]
        MOB["Mobile App — Future (apps/mobile)"]
    end

    subgraph Backend["Express 5 REST API (apps/api • /api/v1/*)"]
        ROUTES["Express 5 Routers & Zod Validators"]
        AUTH["Dual Auth (Cookies + Bearer JWT + Guest Token)"]
        SERVICES["Domain Services (RSVP, Courts, Pricing, Payments)"]
        CRON["Cron Worker (node-cron Recurring Sessions)"]
        STORAGE["Storage Adapter (Local / S3 / R2)"]
        PUSHSVC["Unified Push Dispatcher (Web Push + Mobile Ready)"]
    end

    subgraph Data["Persistence & Push Services"]
        PG[("PostgreSQL 16+ (Drizzle ORM)")]
        OBJ[("Private Receipt Object Storage")]
        PUSHPROV["Web Push (VAPID) / Expo / FCM / APNs"]
    end

    WEB <-->|"HTTPS JSON + HTTP-only Cookies"| ROUTES
    MOB <-->|"HTTPS JSON + Bearer JWT"| ROUTES
    ROUTES --> AUTH --> SERVICES
    SERVICES <--> PG
    CRON <--> PG
    SERVICES --> STORAGE <--> OBJ
    SERVICES --> PUSHSVC --> PUSHPROV
    PUSHPROV --> SW
    PUSHPROV --> MOB
```

---

## 2. Monorepo Directory Layout (`npm workspaces`)

```text
racketpal/
├── apps/
│   ├── api/                              # Standalone Express 5 + TypeScript REST API
│   │   ├── src/
│   │   │   ├── app.ts                    # Express 5 app setup (helmet, cors, parsers, routes, errorHandler)
│   │   │   ├── server.ts                 # HTTP server entrypoint + graceful shutdown + cron boot
│   │   │   ├── config/
│   │   │   │   └── env.ts                # Zod-validated environment config
│   │   │   ├── db/
│   │   │   │   ├── index.ts              # pg Pool + Drizzle db instance
│   │   │   │   └── schema.ts             # Complete Drizzle PostgreSQL schema (see docs/DATABASE.md)
│   │   │   ├── middleware/
│   │   │   │   ├── auth.ts               # requireUser(), resolveParticipantActor(), requireGroupAdmin(), requireSessionAdmin()
│   │   │   │   ├── validate.ts           # validateBody(), validateQuery(), validateParams() using Zod
│   │   │   │   ├── upload.ts             # multer config + magic-byte MIME & <= 5 MB validator
│   │   │   │   ├── rateLimit.ts          # Auth & upload rate limiters (express-rate-limit)
│   │   │   │   └── errorHandler.ts       # Express 5 4-arity (err, req, res, next) JSON error handler
│   │   │   ├── routes/                   # Thin Express 5 routers mounted under /api/v1/*
│   │   │   │   ├── index.ts
│   │   │   │   ├── health.routes.ts
│   │   │   │   ├── auth.routes.ts
│   │   │   │   ├── courts.routes.ts
│   │   │   │   ├── groups.routes.ts
│   │   │   │   ├── schedules.routes.ts
│   │   │   │   ├── sessions.routes.ts
│   │   │   │   ├── invites.routes.ts
│   │   │   │   ├── payments.routes.ts
│   │   │   │   ├── receipts.routes.ts
│   │   │   │   ├── notifications.routes.ts
│   │   │   │   └── push.routes.ts
│   │   │   ├── services/                 # Transactional business logic
│   │   │   │   ├── auth.service.ts       # Password hashing, JWT access + rotating refresh tokens
│   │   │   │   ├── court.service.ts      # Saved courts CRUD + transactional session court expansion
│   │   │   │   ├── rsvp.service.ts       # Transactional RSVP + FIFO waitlist promotion
│   │   │   │   ├── pricing.service.ts    # Recomputes & persists session_participants amounts
│   │   │   │   ├── payment.service.ts    # Submission, approval, rejection, refund_due logic
│   │   │   │   ├── notification.service.ts # In-app DB writes + Web/Mobile push dispatch
│   │   │   │   └── recurring.service.ts  # Generates upcoming sessions from recurring_schedules
│   │   │   ├── jobs/
│   │   │   │   └── recurring.job.ts      # node-cron daily schedule runner
│   │   │   └── utils/
│   │   │       ├── errors.ts             # AppError class with HTTP status + machine error code
│   │   │       ├── jwt.ts                # Access/refresh JWT sign & verify + SHA-256 token hashing
│   │   │       ├── storage.ts            # Receipt storage adapter (Local disk / S3 / R2 / Supabase)
│   │   │       └── push.ts               # web-push VAPID wrapper + mobile push hook + 410 cleanup
│   │   ├── drizzle/                      # Generated SQL migrations (drizzle-kit)
│   │   ├── tests/                        # Supertest + Vitest API & concurrency integration tests
│   │   ├── drizzle.config.ts
│   │   ├── tsconfig.json
│   │   └── package.json
│   │
│   ├── web/                              # Nuxt 4 web client (srcDir: 'app/')
│   │   ├── app/
│   │   │   ├── assets/css/main.css       # Tailwind CSS entrypoint
│   │   │   ├── components/
│   │   │   │   ├── common/               # AppHeader, StatusBadge, CopyButton, Toast
│   │   │   │   ├── courts/               # CourtCard, CourtFormModal, SessionCourtsList, AddSessionCourtDrawer
│   │   │   │   ├── groups/               # GroupCard, RosterList, RecurringRuleModal
│   │   │   │   ├── sessions/             # SessionCard, RsvpBar, WaitlistPanel, ShareSheet
│   │   │   │   └── payments/             # PlayerPaymentCard, SubmitPaymentDrawer, ApprovalQueue, ReceiptLightbox, EditAmountModal
│   │   │   ├── composables/
│   │   │   │   ├── useApi.ts             # Typed $fetch wrapper pointing to NUXT_PUBLIC_API_BASE_URL (/api/v1) with auto token refresh
│   │   │   │   ├── useAuth.ts            # Current user + guest token helpers
│   │   │   │   ├── usePushNotifications.ts # SW registration & VAPID subscription
│   │   │   │   ├── useWhatsAppShare.ts   # Formatted wa.me & copy-text builders
│   │   │   │   └── useMoney.ts           # Minor-unit <-> formatted currency display
│   │   │   ├── layouts/
│   │   │   │   ├── default.vue           # Authenticated shell (top nav + mobile bottom bar)
│   │   │   │   └── public.vue            # Minimal layout for /invite/[token] & auth pages
│   │   │   ├── middleware/
│   │   │   │   └── auth.ts               # Protects authenticated routes
│   │   │   ├── pages/
│   │   │   │   ├── index.vue             # Landing (logged out) / Dashboard (logged in)
│   │   │   │   ├── login.vue
│   │   │   │   ├── register.vue
│   │   │   │   ├── courts/index.vue      # Saved Courts / Venues Directory
│   │   │   │   ├── groups/
│   │   │   │   │   ├── index.vue
│   │   │   │   │   ├── [id].vue
│   │   │   │   │   └── join/[code].vue
│   │   │   │   ├── sessions/
│   │   │   │   │   ├── new.vue
│   │   │   │   │   └── [id].vue
│   │   │   │   ├── invite/[token].vue    # SSR public invite page with OG meta tags
│   │   │   │   ├── notifications.vue
│   │   │   │   └── settings.vue
│   │   │   ├── app.vue
│   │   │   └── error.vue
│   │   ├── public/
│   │   │   ├── sw.js                     # Web Push + notificationclick Service Worker
│   │   │   ├── manifest.webmanifest      # PWA manifest (Add-to-Home-Screen & iOS Web Push)
│   │   │   └── icons/
│   │   ├── tests/e2e/                    # Playwright E2E flows
│   │   ├── nuxt.config.ts
│   │   └── package.json
│   │
│   └── mobile/                           # (Future v2) Expo / React Native app consuming /api/v1/*
│
├── packages/
│   └── shared/                           # @racketpal/shared workspace package
│       ├── src/
│       │   ├── schemas/                  # Zod schemas (auth, group, court, session, rsvp, payment)
│       │   ├── types/                    # Shared TypeScript interfaces & enums
│       │   ├── utils/
│       │   │   ├── pricing.ts            # Pure deterministic cost-split & override calculator
│       │   │   └── whatsapp.ts           # Pure message formatters
│       │   └── index.ts
│       ├── tests/                        # Vitest unit tests (pricing, whatsapp)
│       └── package.json
│
├── docs/                                 # Complete specification & blueprint suite (this folder)
├── docker-compose.yml                    # Optional local PostgreSQL 16
├── tsconfig.base.json
└── package.json                          # npm workspaces root
```

---

## 3. Core Architectural Mechanisms

### 3.1 Dual-Mode Authentication (Web + Mobile + Guest)
Because `apps/api` serves both browser clients and future native mobile apps, authentication uses **stateless short-lived JWT Access Tokens (15 minutes)** paired with **stateful rotating Refresh Tokens (30 days)** stored as SHA-256 hashes in PostgreSQL (`refresh_tokens`):

1. **Web Client (`apps/web` — Nuxt 4)**:
   - On login/register/refresh, Express sets HTTP-only, `Secure`, `SameSite=Lax` cookies (`rp_access`, `rp_refresh`).
   - `useApi.ts` sends `credentials: 'include'`; on `401`, it transparently calls `POST /api/v1/auth/refresh` and retries once.
2. **Mobile Client (`apps/mobile` — Future Expo / React Native)**:
   - Login/register returns `{ accessToken, refreshToken, expiresIn, user }` in the JSON response when `X-Client-Platform: mobile` (or default token payload) is requested.
   - Mobile stores `refreshToken` in OS Keychain / SecureStore and sends `Authorization: Bearer <accessToken>` on every request.
   - `auth.ts` middleware accepts **either** `Authorization: Bearer <token>` OR the `rp_access` HTTP-only cookie seamlessly!
3. **Guest Participant (`X-Guest-Token`)**:
   - Unauthenticated friends who RSVP via `/invite/[token]` receive a cryptographically random 32-byte `guest_token` stored on `session_participants`.
   - Both Web (localStorage / cookie) and Mobile pass `X-Guest-Token: <guest_token>` to update their RSVP or submit payment proof.
   - Signing up later calls `POST /api/v1/auth/claim-guest` to link guest participations to their new `user_id`.

### 3.2 Authorization (RBAC Matrix)

| Action | Public / Guest | Session Participant (`user_id` or `guest_token`) | Group Member | Session Creator / Group Admin |
| :--- | :---: | :---: | :---: | :---: |
| View `/api/v1/invites/:token` summary | Yes | Yes | Yes | Yes |
| RSVP (`Going` / `Maybe` / `Declined`) | Yes (creates guest) | Own RSVP | Yes | Yes |
| Submit `"I Paid"` + upload receipt | No | Own participant row | Own participant row | Yes |
| View uploaded receipt image | **No** | **Own receipt only** | **No** | **All receipts in session** |
| Approve / Reject payment | No | No | No | **Yes** |
| Set custom player amount / discount | No | No | No | **Yes** |
| Manage saved group courts (`courts`) | No | No | View Only | **Yes** |
| Add / remove court on active session (`session_courts`) | No | No | No | **Yes** |
| Edit `max_players` / manual waitlist promote | No | No | No | **Yes** |
| Lock / Cancel / Complete session | No | No | No | **Yes** |
| Manage group roster & recurring rules | No | No | No | **Yes** |

### 3.3 Express 5 Error Handling & Middleware Pipeline
- **Express 5 Async Support**: Express 5 natively catches rejected `async` route/middleware promises and forwards them directly to the final 4-arity error middleware `(err, req, res, next)` mounted after all routers—no `try/catch` boilerplate or `express-async-errors` patch required.
- **Middleware Order in `apps/api/src/app.ts`**:
  1. `helmet()` security headers
  2. `cors({ origin: allowedOrigins, credentials: true })` (allows configured web origins; mobile native clients don't send browser `Origin` headers and pass cleanly)
  3. `express.json({ limit: '1mb' })` & `cookieParser()`
  4. Rate limiting on `/api/v1/auth/*` and `/api/v1/uploads/*`
  5. Versioned routes under `/api/v1`
  6. `404` catch-all + centralized `errorHandler(err, req, res, next)` formatting `AppError` and `ZodError` into `{ error: { code, message, details } }`.

### 3.4 Concurrency Control for Fixed Player Limits & Waitlist
Every RSVP mutation (`rsvp.service.ts`) and `+ Add Court` expansion (`court.service.ts`) runs inside a single PostgreSQL transaction:
1. Acquire a row-level lock on the session:
   `SELECT id, max_players, status FROM sessions WHERE id = $1 FOR UPDATE`
2. Reject if `status` is `'locked'`, `'completed'`, or `'cancelled'`.
3. Count current `rsvp_status = 'going'` rows for `session_id`.
4. Decide `going` vs `waitlist` (`max(waitlist_position) + 1`), apply update, and on dropout or `+ Add Court`, atomically promote the lowest `waitlist_position` row(s) and re-sequence remaining waitlist rows.
5. Sync `sessions.status` (`'full'` if `going_count >= max_players`, else `'open'`).
6. Recalculate equal-split amounts inside the same transaction.
7. Commit, and **after commit** dispatch In-App + Web/Mobile Push notifications.

### 3.5 Pure Pricing Engine (`packages/shared/src/utils/pricing.ts`)
Sharing `pricing.ts` via `@racketpal/shared` guarantees that `apps/api`, `apps/web`, and future `apps/mobile` compute identical integer minor-unit amounts:
- All amounts are stored in **minor units** (`₹200` = `20000` paise; `$10` = `1000` cents).
- Equal-split ceiling rule: `Math.ceil(remainingPool / splitCount / 100) * 100` (rounds up to the nearest major currency unit).
- Non-`going` participants always evaluate to `0`.

### 3.6 Receipt File Upload & Private Serving (`apps/api/src/utils/storage.ts`)
Payment screenshots are NEVER exposed in any public static folder:
- **Upload (`multer` memoryStorage + magic-byte validation)**:
  - Allowed MIME types verified via magic bytes: `image/jpeg`, `image/png`, `image/webp`.
  - Max file size: **5 MB**.
  - Randomized storage keys: `receipts/{sessionId}/{uuid}.{ext}`.
- **Storage Drivers** (`STORAGE_DRIVER` env var):
  - `local`: Saves to `./.data/uploads/` (gitignored, outside public web root).
  - `s3`: Uploads to private S3-compatible bucket (Supabase Storage S3, Cloudflare R2, AWS S3).
- **Private Access**:
  - Web and Mobile request `GET /api/v1/receipts/:submissionId` with normal auth credentials.
  - Express verifies the caller is either the submitting participant OR the session creator / group admin, then streams the image (or returns/redirects to a 60-second pre-signed S3 URL).

### 3.7 Recurring Session Generation & Public Invite SSR
- **Recurring Cron**: `apps/api/src/jobs/recurring.job.ts` runs daily via `node-cron` (and can also be invoked externally via secret-protected `POST /api/v1/internal/cron/recurring`), idempotently creating upcoming sessions per `(schedule_id, session_date)` and notifying group members.
- **Public Invite SSR**: When someone pastes `https://racketpal.app/invite/<token>` into WhatsApp, `apps/web/app/pages/invite/[token].vue` fetches `GET ${apiBaseUrl}/api/v1/invites/${token}` during Nuxt SSR via `useAsyncData`, injecting `og:title` and `og:description` meta tags into the HTML response.
