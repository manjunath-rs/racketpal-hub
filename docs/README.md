# RacketPal — Documentation & Build Blueprint

**RacketPal** is a mobile-first badminton session & payment tracker built as a **pnpm workspaces monorepo** featuring a standalone **Express 5 + TypeScript REST API (`/api/v1/*`)**, a **Nuxt 4** web app, and **PostgreSQL + Drizzle ORM**—so both the web app and a future native mobile app (Expo / React Native / Flutter) share the exact same backend API and validation package (`@racketpal/shared`).

---

## Core Capabilities (v1)

- **Reusable Friend Groups & Saved Rosters**: Create permanent badminton squads (e.g., *Sunday Smashers*) with saved members, default court, default max players, and organizer payment details (UPI / bank info).
- **Saved Courts Directory & Multi-Court Session Expansion**: Save reusable courts/venues (address, Google Maps link, surface type, hourly rate, default players/court) and click **"+ Add Court"** on any active session when the waitlist grows to expand slots, auto-promote waitlisted players in FIFO order, and recalculate court costs.
- **Recurring Weekly Sessions & One-Off Games**: Schedule one-time sessions for a chosen date or automate recurring weekly sessions that open RSVP slots on schedule.
- **Shareable Invite Links & RSVP**: Generate a shareable link (one-tap WhatsApp or copy) where friends RSVP as **Going**, **Maybe**, or **Can't Make It**.
- **Fixed Player Limit & Automatic FIFO Waitlist**: Once confirmed players reach `max_players` (e.g., 4 or 8), additional `Going` RSVPs are automatically placed on a numbered waitlist (`#1`, `#2`, ...) and auto-promoted in FIFO order whenever a confirmed player cancels.
- **Flexible Cost Splitting & Custom Per-Player Amounts**: Support fixed per-player fees OR equal splits of total court + shuttlecock costs, with per-player custom overrides or adjustments (e.g., `-₹50` for bringing shuttlecocks, `+₹50` guest fee).
- **Manual Payment Proof & Confirmation Loop**:
  1. Invited friend sees their exact amount due and the organizer's payment details (UPI / bank transfer / cash).
  2. After paying externally, the friend clicks **"I Paid"**, optionally attaching a **receipt screenshot**, **transaction reference ID**, and note.
  3. The organizer is immediately notified (In-App + Web Push, plus optional one-tap WhatsApp ping) and clicks **Approve** (`Paid`) or **Reject** (with reason so the friend can re-submit).
- **Notifications Everywhere**: In-app notification inbox, **Web Push notifications** (via Service Worker + VAPID), and one-tap **WhatsApp / Copy Message** share templates.

---

## Documentation Index

All specification and build documents live in this `docs/` directory so the monorepo root stays clean for `apps/api`, `apps/web`, and `packages/shared`.

| Document | Purpose | Audience / Usage |
| :--- | :--- | :--- |
| [AGENTS.md](./AGENTS.md) | AI coding-agent playbook: monorepo & Express 5 rules, invariants, and commands | AI coding agents & contributors |
| [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) | Approved architectural defaults, scope, and Master Implementation Checklist | Project kickoff & progress tracking |
| [PRD.md](./PRD.md) | Product requirements, personas, business rules, and edge cases | Product & QA reference |
| [USER_FLOWS.md](./USER_FLOWS.md) | State machines, sequence diagrams, and mobile-first UI wireframes | UI/UX & frontend build |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Monorepo (`apps/api`, `apps/web`, `packages/shared`), dual auth, security, and concurrency | Backend & full-stack build |
| [DATABASE.md](./DATABASE.md) | PostgreSQL ERD, Drizzle ORM schema, indexes, and transactional locking | Database & migrations |
| [API.md](./API.md) | Express 5 `/api/v1/*` REST endpoints, Zod contracts, dual auth, and error format | Web & Mobile API integration |
| [NOTIFICATIONS_AND_PUSH.md](./NOTIFICATIONS_AND_PUSH.md) | Notification event matrix, Web/Mobile Push dispatcher, and WhatsApp templates | Notifications & PWA/mobile setup |
| [IMPLEMENTATION_ROADMAP.md](./IMPLEMENTATION_ROADMAP.md) | 6-phase build plan, split `.env` reference, Supertest/Vitest/Playwright tests, and deployment | Step-by-step execution |

---

## Tech Stack Summary

| Layer | Technology |
| :--- | :--- |
| **Monorepo** | `pnpm workspaces` (`apps/api`, `apps/web`, `packages/shared`, future `apps/mobile`) |
| **Backend API** | Standalone **Express 5 + TypeScript** (`/api/v1/*`), `helmet`, `cors`, `multer`, `node-cron` |
| **Web Frontend** | **Nuxt 4** (`apps/web/app/`, Vue 3, Composition API, TypeScript, Tailwind CSS) |
| **Database** | PostgreSQL 16+ (local Docker, Supabase, or Neon) |
| **ORM & Migrations** | Drizzle ORM (`drizzle-orm/node-postgres`) + Drizzle Kit (`apps/api`) |
| **Shared Contracts** | `@racketpal/shared` (Zod schemas, TypeScript types, `pricing.ts`, `whatsapp.ts`) |
| **Authentication** | Dual-mode **JWT Access (15m) + Rotating Refresh Token (30d)**: HTTP-only cookies for Web, `Authorization: Bearer` for Mobile, `X-Guest-Token` for Guests |
| **File Storage (Receipts)** | Storage adapter (`apps/api/src/utils/storage.ts`): local disk in dev, private S3 / Supabase Storage / Cloudflare R2 in prod |
| **Notifications** | In-app DB feed + `web-push` (VAPID) + Mobile Push ready (`mobile_push_tokens`) + `wa.me` share deep links |
| **Testing** | Vitest (unit) + Supertest (Express API & concurrency integration) + Playwright (Web E2E) |

---

## Recommended Reading Order

1. Start with [PRD.md](./PRD.md) and [USER_FLOWS.md](./USER_FLOWS.md) to review all product rules (waitlist FIFO promotion, custom amounts, and payment confirmation).
2. Review [DATABASE.md](./DATABASE.md) and [API.md](./API.md) for the exact data contracts.
3. Use [ARCHITECTURE.md](./ARCHITECTURE.md) and [NOTIFICATIONS_AND_PUSH.md](./NOTIFICATIONS_AND_PUSH.md) during implementation.
4. Follow [IMPLEMENTATION_ROADMAP.md](./IMPLEMENTATION_ROADMAP.md) phase-by-phase to scaffold, test, and deploy RacketPal.
