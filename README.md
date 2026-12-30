# RacketPalHub

**RacketPalHub** (`racketpalhub.com`) is a mobile-first badminton club & session management web app for organizing matches, managing fixed player limits with automatic FIFO waitlists, reusing saved club courts, and tracking player payment status.

---

## Features

- **Badminton Session Scheduling:** Create single or multi-slot club sessions with venue details, court assignments, player limits, and waitlist caps.
- **Shareable Invite Links & RSVP:** Generate unique `/invite/:token` links with rich WhatsApp link previews so players can RSVP (`Going`, `Maybe`, or `Can't Make It`).
- **Automatic FIFO Waitlist:** When a session fills up, additional `Going` RSVPs join a numbered waitlist and auto-promote in FIFO order if someone drops out or capacity increases.
- **Saved Courts & Multi-Court Expansion:** Maintain a reusable directory of club courts (hall number, court number, surface type, Google Maps link) and add extra courts to an active session to expand player slots.
- **Players Dashboard & Excel Export:** Live filterable view of Registered, Waiting List, Paid, and Pending players with one-click `.xlsx` export and WhatsApp summary copy.
- **Dark & Light Themes:** Custom badminton court-inspired dark and light themes with instant switching and persistent preference.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Monorepo** | npm workspaces (`apps/web`, `apps/api`, `packages/shared`) |
| **Frontend** | Nuxt 4, Vue 3, TypeScript, Tailwind CSS v4, Lucide Icons |
| **Backend API** | Express 5, TypeScript, Zod, Helmet, CORS |
| **Database** | PostgreSQL + Drizzle ORM |
| **Auth** | JWT Access + Rotating Refresh Tokens (HTTP-only cookies + Bearer support) |
| **Testing** | Vitest + Supertest |

---

## Monorepo Structure

```text
.
├── apps/
│   ├── api/            # Express 5 + Drizzle REST API (/api/v1/*)
│   └── web/            # Nuxt 4 + Tailwind CSS v4 web app
└── packages/
    └── shared/         # Shared Zod schemas, TypeScript types & helpers
```

---

## Getting Started

### Prerequisites

- Node.js `>= 20`
- npm `>= 10`
- PostgreSQL `16+` (or Docker via `docker-compose.yml`)

### 1. Install Dependencies

```bash
npm install
npm run build:shared
```

### 2. Configure Environment Variables

Copy the example templates and update values for your local environment:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

### 3. Setup Database

Start PostgreSQL (or run `docker compose up -d`), then run migrations and optionally seed demo data:

```bash
npm run db:migrate
npm run db:seed
```

### 4. Run Development Servers

```bash
npm run dev
```

- **Web App:** `http://localhost:3000`
- **API Server:** `http://localhost:4000/api/v1`

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Run both API and Web dev servers concurrently |
| `npm run build` | Build `shared`, `api`, and `web` for production |
| `npm run typecheck` | Run TypeScript type checks across all workspaces |
| `npm run test` | Run Vitest unit & API test suites |
| `npm run db:generate` | Generate Drizzle SQL migrations from schema changes |
| `npm run db:migrate` | Apply pending database migrations |
| `npm run db:seed` | Seed sample users, courts, and sessions for development |
| `npm run db:studio` | Open Drizzle Studio database viewer |

---

## CI/CD & Production Deployment (`dev` -> `main`, Zero SSH Keys)

This repository is configured for **Hostinger Business Web Hosting (Node.js Web Apps + GitHub OAuth auto-deploy)** with managed cloud PostgreSQL (**Supabase** or **Neon**)—no SSH keys or Docker required:

1. **Develop on `dev`:** Push changes or merge feature PRs into `dev`.
2. **Automated CI & Release PR:** [ci.yml](.github/workflows/ci.yml) and [promote-dev-to-main.yml](.github/workflows/promote-dev-to-main.yml) run PostgreSQL migrations, typechecks, Vitest/Supertest suites, and production builds. Once green, GitHub Actions automatically opens or updates a **`🚀 Release: Promote dev to main`** Pull Request.
3. **Merge to Auto-Deploy:** Merging that PR into `main` automatically:
   - Triggers **Hostinger Business Web Hosting** to pull `main`, build, and restart your Node.js Web Apps via GitHub OAuth.
   - Runs [db-migrate.yml](.github/workflows/db-migrate.yml) to apply any new Drizzle migrations to your production PostgreSQL database.

### One-Time GitHub Setup (Only 1 Secret)

1. Enable PR creation for workflows: **Settings → Actions → General → Workflow permissions → Allow GitHub Actions to create and approve pull requests**.
2. Create an environment named **`production`** under **Settings → Environments**, restrict deployment branches to **`main`**, and add **1 secret**:

| Secret | Value |
| :--- | :--- |
| `DATABASE_URL` | Your production PostgreSQL connection URL (Supabase Session Pooler or Neon SSL URL) |

### Hostinger Business Web Hosting Setup (hPanel)

Create two **Node.js Web Apps** connected to this repository's `main` branch via **Import Git Repository (GitHub OAuth)**:

| App | Domain | Build Command | Start Command |
| :--- | :--- | :--- | :--- |
| **Web Frontend** | `racketpalhub.com` | `npm run build:web` | `npm run start:web` |
| **Backend API** | `api.racketpalhub.com` | `npm run build:api` | `npm run start:api` |

Add each app's production environment variables inside Hostinger hPanel (using `apps/web/.env.example` and `apps/api/.env.example` as reference).

