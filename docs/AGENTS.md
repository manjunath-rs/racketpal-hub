# AGENTS.md — AI Coding Agent Playbook for RacketPal

This file defines the engineering rules, domain invariants, monorepo layout, and verification workflow for any AI coding agent building or modifying **RacketPal**.

---

## 1. Project Overview & Source-of-Truth Docs

**RacketPal** is an **npm workspaces monorepo** powering both web and future mobile clients:
- **`apps/api`**: Standalone **Express 5 + TypeScript** REST API (`/api/v1/*`) + **PostgreSQL 16 + Drizzle ORM**.
- **`apps/web`**: **Nuxt 4** (Vue 3 + Tailwind CSS) mobile-first web app consuming `apps/api`.
- **`packages/shared`**: `@racketpal/shared` (Zod schemas, TypeScript types, `pricing.ts`, `whatsapp.ts`).
- **`apps/mobile`** *(Future v2)*: Native mobile app consuming the exact same `/api/v1/*` endpoints.

Before making changes, consult the authoritative spec in `docs/`:

| When working on... | Read first |
| :--- | :--- |
| Product rules, waitlist, courts, payment edge cases | [docs/PRD.md](./PRD.md) |
| Database tables, enums, indexes, transactional SQL | [docs/DATABASE.md](./DATABASE.md) |
| Express 5 `/api/v1/*` endpoints, Zod contracts, errors | [docs/API.md](./API.md) |
| Monorepo layout, Express middleware, dual auth, RBAC | [docs/ARCHITECTURE.md](./ARCHITECTURE.md) |
| State machines, sequence flows, mobile wireframes | [docs/USER_FLOWS.md](./USER_FLOWS.md) |
| In-app alerts, WhatsApp templates, Web/Mobile Push | [docs/NOTIFICATIONS_AND_PUSH.md](./NOTIFICATIONS_AND_PUSH.md) |
| Master phase checklist & approved defaults | [docs/IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) |
| Step-by-step build order, `.env`, test cases | [docs/IMPLEMENTATION_ROADMAP.md](./IMPLEMENTATION_ROADMAP.md) |

---

## 2. Monorepo & Express 5 / Nuxt 4 Guardrails

1. **Strict Separation of Concerns**:
   - **Never put business logic or database queries inside `apps/web`**. `apps/web` is a client of `apps/api` (`/api/v1/*`) so mobile apps inherit 100% of server behavior automatically.
   - Keep Express route handlers in `apps/api/src/routes/` thin; place all transactional business logic in `apps/api/src/services/*.service.ts`.
   - Put shared Zod schemas, enums, and pure utilities (`pricing.ts`, `whatsapp.ts`) in `packages/shared` (`@racketpal/shared`).
2. **Express 5 Error Handling & Validation**:
   - Rely on Express 5 native async promise rejection forwarding—throw `AppError` (status + machine `code` + `message`) and let the final 4-arity `errorHandler(err, req, res, next)` serialize `{ error: { code, message, details } }`.
   - Validate every Express route's `req.body`, `req.query`, and `req.params` via Zod middleware (`validateBody`, `validateQuery`, `validateParams`).
   - Always mount `helmet()`, `cors()` (explicit web origins + `credentials: true`), `cookieParser()`, and auth/upload rate limiters in `apps/api/src/app.ts`.
3. **Dual-Mode Auth (Web Cookies + Mobile Bearer JWT)**:
   - `apps/api/src/middleware/auth.ts` MUST accept both `Authorization: Bearer <accessToken>` (mobile/API) AND HTTP-only cookie `rp_access` (web), plus `X-Guest-Token` for guest participants.
   - Store refresh tokens in `refresh_tokens` strictly as **SHA-256 hashes** (`token_hash`) and rotate on every `POST /api/v1/auth/refresh`.
4. **Money Arithmetic & Migrations**:
   - **ALWAYS** store and calculate money in integer minor units (`*_minor`, e.g., `₹200.00` = `20000` paise). Never use floating-point numbers.
   - Edit `apps/api/src/db/schema.ts` and generate SQL migrations via `npm run db:generate`. Never drift schema without a migration in `apps/api/drizzle/`.

---

## 3. Non-Negotiable Domain Invariants (Never Break)

1. **Row-Level Locking on Capacity Mutations**:
   - Every RSVP change (`going` / `maybe` / `declined`), participant removal, `max_players` edit, and **`+ Add Court`** action MUST run inside a single PostgreSQL transaction starting with:
     `SELECT id, max_players, status FROM sessions WHERE id = $1 FOR UPDATE`
   - Confirmed count (`rsvp_status = 'going'`) MUST NEVER exceed `max_players` (unless explicitly expanded by an organizer).
2. **Contiguous FIFO Waitlist & Post-Commit Notifications**:
   - Overflow `Going` RSVPs receive `rsvp_status = 'waitlist'` and contiguous 1-based `waitlist_position` (`1, 2, 3...`).
   - Whenever a slot opens (cancellation, removal, or `+ Add Court`), promote the lowest `waitlist_position` player(s) atomically and re-compact remaining positions.
   - Dispatch In-App + Web/Mobile Push notifications **only after** the database transaction commits, and never allow a failed push delivery to fail the API response.
3. **Court Snapshot Integrity & Removal Guardrail**:
   - `session_courts` MUST store snapshot copies of `court_name`, `court_number`, `surface_type`, `address`, `maps_url`, and `court_cost_minor`. Editing or archiving a saved court in `courts` MUST NOT alter historical sessions.
   - Deleting a `session_courts` row with `reduceMaxPlayers=true` MUST fail with `409 COURT_SLOTS_IN_USE` if `new_max_players < current_going_count`.
4. **Append-Only Payment Audit Trail**:
   - Never overwrite or delete `payment_submissions` rows. Rejections and resubmissions append new records.
   - Block submitting a new payment proof when the participant already has a `status = 'pending'` submission (`409 PAYMENT_ALREADY_PENDING`).
   - When a `paid` participant cancels their RSVP (or the session is cancelled), transition `payment_status` to `'refund_due'`.
5. **Private Receipt Storage**:
   - Never save uploaded payment screenshots inside any public static folder.
   - Parse uploads with `multer` (`memoryStorage`), validate image MIME types using magic bytes (`image/jpeg`, `image/png`, `image/webp`), and enforce a `<= 5 MB` cap.
   - Serve receipts exclusively through `GET /api/v1/receipts/:submissionId` after verifying the caller is either the submitting participant or a session creator/group admin.
6. **Public Invite SSR & Mobile-First Tailwind UI**:
   - `apps/web/app/pages/invite/[token].vue` MUST fetch `GET /api/v1/invites/:token` server-side during Nuxt SSR to emit Open Graph meta tags (`og:title`, `og:description`) for rich WhatsApp previews.
   - Style `apps/web` strictly with **Tailwind CSS v4 utility classes** and `@theme` tokens in `apps/web/app/assets/css/main.css`—do not introduce standalone CSS/SCSS files or component `<style>` blocks. Reuse primitives from `apps/web/app/components/common/`.
   - Design all core flows (RSVP, Add Court, Copy UPI, Upload Receipt, Approve/Reject) mobile-first for `360px–430px` viewports with `min-h-11` (`44px`) touch targets.

---

## 4. Standard Workspace Commands

```bash
# Run Express API + Nuxt Web in parallel
npm run dev

# Run individually
npm run dev:api
npm run dev:web

# Database migrations (Drizzle Kit inside apps/api)
npm run db:generate
npm run db:migrate

# Typechecking across all workspaces
npm run typecheck

# Unit tests (@racketpal/shared) & API integration tests (Supertest + Vitest)
npm test

# Web E2E tests (Playwright — Phase 6)
npm run test:e2e -w apps/web

# Production builds (shared -> api -> web)
npm run build
```

---

## 5. Agent Workflow & Checklist Discipline

1. **Follow the Master Checklist**: Check [docs/IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) before starting a phase, implement tasks in order, and mark completed items `[x]` only after verifying tests pass.
2. **Test Critical Paths**: Whenever touching `rsvp.service.ts`, `court.service.ts`, `pricing.ts`, or `payment.service.ts`, run Supertest concurrency, FIFO promotion, rounding, and authorization tests before finishing.
3. **Keep Docs in Sync**: If an API endpoint, error code, or table column changes during implementation, update `docs/DATABASE.md` and `docs/API.md` in the same PR/commit.
