# Database Schema & Data Model — RacketPal (PostgreSQL + Drizzle ORM)

This document defines the complete relational database schema for RacketPal using **PostgreSQL 16+** and **Drizzle ORM** (`drizzle-orm/pg-core`).

---

## 1. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "holds sessions"
    users ||--o{ groups : "creates"
    users ||--o{ group_members : "belongs to"
    users ||--o{ courts : "adds saved court"
    groups ||--o{ group_members : "has roster"
    groups ||--o{ courts : "owns saved courts"
    groups ||--o{ recurring_schedules : "defines"
    groups ||--o{ sessions : "hosts"
    courts ||--o{ recurring_schedules : "default venue for"
    courts ||--o{ session_courts : "referenced by"
    recurring_schedules ||--o{ sessions : "generates"
    users ||--o{ sessions : "organizes"
    sessions ||--o{ session_courts : "books 1+ courts"
    sessions ||--o{ session_participants : "tracks RSVP & dues"
    users ||--o{ session_participants : "participates as"
    session_participants ||--o{ payment_submissions : "submits proof"
    sessions ||--o{ payment_submissions : "collects"
    users ||--o{ payment_submissions : "reviews"
    users ||--o{ notifications : "receives"
    users ||--o{ push_subscriptions : "registers web push"
    users ||--o{ mobile_push_tokens : "registers mobile push"

    users {
        uuid id PK
        varchar name
        varchar email UK
        varchar phone
        varchar default_payment_upi
        boolean is_guest
        timestamp created_at
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK
        varchar device_info
        timestamp expires_at
        timestamp revoked_at
    }

    groups {
        uuid id PK
        varchar name
        uuid creator_id FK
        uuid default_court_id FK
        varchar default_venue
        int default_max_players
        varchar default_currency
        varchar default_payment_upi
        varchar invite_code UK
    }

    courts {
        uuid id PK
        uuid group_id FK
        uuid created_by FK
        varchar name
        text address
        text maps_url
        varchar default_court_number
        enum surface_type
        int hourly_rate_minor
        int default_players_per_court
        boolean is_archived
    }

    group_members {
        uuid id PK
        uuid group_id FK
        uuid user_id FK
        enum role
        timestamp joined_at
    }

    recurring_schedules {
        uuid id PK
        uuid group_id FK
        uuid court_id FK
        int court_count
        varchar title
        int day_of_week
        time start_time
        time end_time
        int max_players
        enum pricing_mode
        int auto_create_days_before
        boolean is_active
    }

    sessions {
        uuid id PK
        uuid group_id FK
        uuid schedule_id FK
        uuid creator_id FK
        varchar title
        date session_date
        time start_time
        time end_time
        int max_players
        varchar invite_token UK
        enum pricing_mode
        int base_fee_minor
        int total_court_cost_minor
        int shuttle_cost_minor
        enum status
    }

    session_courts {
        uuid id PK
        uuid session_id FK
        uuid court_id FK
        varchar court_name
        varchar court_number
        enum surface_type
        time start_time
        time end_time
        int court_cost_minor
        int added_player_slots
    }

    session_participants {
        uuid id PK
        uuid session_id FK
        uuid user_id FK
        varchar guest_name
        varchar guest_token UK
        enum rsvp_status
        int waitlist_position
        int custom_amount_minor
        int adjustment_minor
        int computed_amount_due_minor
        enum payment_status
    }

    payment_submissions {
        uuid id PK
        uuid participant_id FK
        uuid session_id FK
        int amount_paid_minor
        enum payment_method
        varchar transaction_ref
        varchar receipt_url
        enum status
        uuid reviewed_by_user_id FK
        text rejection_reason
    }

    notifications {
        uuid id PK
        uuid user_id FK
        enum type
        varchar title
        text body
        varchar action_url
        boolean is_read
    }

    push_subscriptions {
        uuid id PK
        uuid user_id FK
        text endpoint UK
        text p256dh
        text auth
    }

    mobile_push_tokens {
        uuid id PK
        uuid user_id FK
        enum platform
        text token UK
        varchar device_name
    }
```

---

## 2. PostgreSQL Enums

| Enum Name | Values |
| :--- | :--- |
| `group_role` | `'admin'`, `'member'` |
| `court_surface` | `'wooden'`, `'synthetic'`, `'cement'`, `'other'` |
| `pricing_mode` | `'fixed_per_player'`, `'equal_split'` |
| `session_status` | `'open'`, `'full'`, `'locked'`, `'completed'`, `'cancelled'` |
| `rsvp_status` | `'going'`, `'waitlist'`, `'maybe'`, `'declined'` |
| `payment_status` | `'unpaid'`, `'pending_approval'`, `'paid'`, `'rejected'`, `'waived'`, `'refund_due'` |
| `payment_method` | `'upi'`, `'bank_transfer'`, `'cash'`, `'other'` |
| `payment_submission_status` | `'pending'`, `'approved'`, `'rejected'` |
| `notification_type` | `'session_invite'`, `'rsvp_update'`, `'waitlist_joined'`, `'waitlist_promoted'`, `'court_added'`, `'payment_submitted'`, `'payment_approved'`, `'payment_rejected'`, `'payment_reminder'`, `'session_cancelled'` |
| `push_platform` | `'expo'`, `'fcm'`, `'apns'` |

---

## 3. Drizzle ORM Schema Blueprint (`apps/api/src/db/schema.ts`)

```ts
import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  date,
  time,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

// --- Enums ---
export const groupRoleEnum = pgEnum('group_role', ['admin', 'member'])
export const courtSurfaceEnum = pgEnum('court_surface', [
  'wooden',
  'synthetic',
  'cement',
  'other',
])
export const pricingModeEnum = pgEnum('pricing_mode', ['fixed_per_player', 'equal_split'])
export const sessionStatusEnum = pgEnum('session_status', [
  'open',
  'full',
  'locked',
  'completed',
  'cancelled',
])
export const rsvpStatusEnum = pgEnum('rsvp_status', ['going', 'waitlist', 'maybe', 'declined'])
export const paymentStatusEnum = pgEnum('payment_status', [
  'unpaid',
  'pending_approval',
  'paid',
  'rejected',
  'waived',
  'refund_due',
])
export const paymentMethodEnum = pgEnum('payment_method', [
  'upi',
  'bank_transfer',
  'cash',
  'other',
])
export const paymentSubmissionStatusEnum = pgEnum('payment_submission_status', [
  'pending',
  'approved',
  'rejected',
])
export const notificationTypeEnum = pgEnum('notification_type', [
  'session_invite',
  'rsvp_update',
  'waitlist_joined',
  'waitlist_promoted',
  'court_added',
  'payment_submitted',
  'payment_approved',
  'payment_rejected',
  'payment_reminder',
  'session_cancelled',
])
export const pushPlatformEnum = pgEnum('push_platform', ['expo', 'fcm', 'apns'])

// --- 1. Users ---
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  email: varchar('email', { length: 255 }).unique(),
  phone: varchar('phone', { length: 30 }),
  avatarUrl: text('avatar_url'),
  passwordHash: text('password_hash'),
  oauthProvider: varchar('oauth_provider', { length: 40 }),
  oauthId: varchar('oauth_id', { length: 255 }),
  isGuest: boolean('is_guest').default(false).notNull(),
  defaultPaymentUpi: varchar('default_payment_upi', { length: 120 }),
  defaultPaymentNote: text('default_payment_note'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

// --- 1b. JWT Refresh Tokens (Web & Mobile Multi-Device Auth) ---
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(), // SHA-256 hex
    deviceInfo: varchar('device_info', { length: 255 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('refresh_tokens_user_idx').on(table.userId, table.expiresAt)],
)

// --- 2. Reusable Friend Groups ---
export const groups = pgTable('groups', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  description: text('description'),
  creatorId: uuid('creator_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  defaultCourtId: uuid('default_court_id').references((): AnyPgColumn => courts.id, {
    onDelete: 'set null',
  }),
  defaultVenue: varchar('default_venue', { length: 255 }),
  defaultMaxPlayers: integer('default_max_players').default(4).notNull(),
  defaultCurrency: varchar('default_currency', { length: 3 }).default('INR').notNull(),
  defaultPaymentUpi: varchar('default_payment_upi', { length: 120 }),
  defaultPaymentInstructions: text('default_payment_instructions'),
  inviteCode: varchar('invite_code', { length: 32 }).notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

// --- 2b. Saved Courts / Venues Directory ---
export const courts = pgTable(
  'courts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id').references((): AnyPgColumn => groups.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 160 }).notNull(),
    address: text('address'),
    mapsUrl: text('maps_url'),
    defaultCourtNumber: varchar('default_court_number', { length: 80 }),
    surfaceType: courtSurfaceEnum('surface_type').default('synthetic').notNull(),
    hourlyRateMinor: integer('hourly_rate_minor').default(0).notNull(),
    currency: varchar('currency', { length: 3 }).default('INR').notNull(),
    defaultPlayersPerCourt: integer('default_players_per_court').default(4).notNull(),
    notes: text('notes'),
    isArchived: boolean('is_archived').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('courts_group_archived_idx').on(table.groupId, table.isArchived),
    index('courts_creator_archived_idx').on(table.createdBy, table.isArchived),
  ],
)

// --- 3. Saved Group Roster ---
export const groupMembers = pgTable(
  'group_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: groupRoleEnum('role').default('member').notNull(),
    nickname: varchar('nickname', { length: 80 }),
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('group_members_group_user_uidx').on(table.groupId, table.userId),
    index('group_members_user_idx').on(table.userId),
  ],
)

// --- 4. Recurring Weekly Schedules ---
export const recurringSchedules = pgTable(
  'recurring_schedules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    courtId: uuid('court_id').references(() => courts.id, { onDelete: 'set null' }),
    courtCount: integer('court_count').default(1).notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 160 }).notNull(),
    dayOfWeek: integer('day_of_week').notNull(), // 0 = Sunday .. 6 = Saturday
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    timezone: varchar('timezone', { length: 64 }).default('Asia/Kolkata').notNull(),
    venue: varchar('venue', { length: 255 }).notNull(),
    courtDetails: varchar('court_details', { length: 160 }),
    maxPlayers: integer('max_players').notNull(),
    pricingMode: pricingModeEnum('pricing_mode').default('equal_split').notNull(),
    baseFeeMinor: integer('base_fee_minor').default(0).notNull(),
    totalCourtCostMinor: integer('total_court_cost_minor').default(0).notNull(),
    shuttleCostMinor: integer('shuttle_cost_minor').default(0).notNull(),
    currency: varchar('currency', { length: 3 }).default('INR').notNull(),
    autoCreateDaysBefore: integer('auto_create_days_before').default(5).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    lastGeneratedDate: date('last_generated_date'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('recurring_schedules_active_idx').on(table.isActive, table.groupId)],
)

// --- 5. Badminton Sessions ---
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id').references(() => groups.id, { onDelete: 'set null' }),
    scheduleId: uuid('schedule_id').references(() => recurringSchedules.id, {
      onDelete: 'set null',
    }),
    creatorId: uuid('creator_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 160 }).notNull(),
    sessionDate: date('session_date').notNull(),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    timezone: varchar('timezone', { length: 64 }).default('Asia/Kolkata').notNull(),
    venue: varchar('venue', { length: 255 }).notNull(),
    courtDetails: varchar('court_details', { length: 160 }),
    notes: text('notes'),
    maxPlayers: integer('max_players').notNull(),
    inviteToken: varchar('invite_token', { length: 48 }).notNull().unique(),
    pricingMode: pricingModeEnum('pricing_mode').default('equal_split').notNull(),
    baseFeeMinor: integer('base_fee_minor').default(0).notNull(),
    totalCourtCostMinor: integer('total_court_cost_minor').default(0).notNull(),
    shuttleCostMinor: integer('shuttle_cost_minor').default(0).notNull(),
    currency: varchar('currency', { length: 3 }).default('INR').notNull(),
    paymentUpi: varchar('payment_upi', { length: 120 }),
    paymentInstructions: text('payment_instructions'),
    status: sessionStatusEnum('status').default('open').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('sessions_group_date_idx').on(table.groupId, table.sessionDate),
    index('sessions_creator_date_idx').on(table.creatorId, table.sessionDate),
    // Prevents duplicate auto-generated sessions for the same schedule & date
    uniqueIndex('sessions_schedule_date_uidx')
      .on(table.scheduleId, table.sessionDate)
      .where(sql`${table.scheduleId} IS NOT NULL`),
  ],
)

// --- 5b. Booked Courts Per Session (Supports Multi-Court Expansion) ---
export const sessionCourts = pgTable(
  'session_courts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    courtId: uuid('court_id').references(() => courts.id, { onDelete: 'set null' }),
    courtName: varchar('court_name', { length: 160 }).notNull(),
    courtNumber: varchar('court_number', { length: 80 }),
    surfaceType: courtSurfaceEnum('surface_type').default('synthetic').notNull(),
    address: text('address'),
    mapsUrl: text('maps_url'),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    courtCostMinor: integer('court_cost_minor').default(0).notNull(),
    addedPlayerSlots: integer('added_player_slots').default(4).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('session_courts_session_idx').on(table.sessionId, table.createdAt)],
)

// --- 6. Session Participants (RSVP, Waitlist, Custom Amounts & Payment Status) ---
export const sessionParticipants = pgTable(
  'session_participants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestName: varchar('guest_name', { length: 120 }),
    guestPhone: varchar('guest_phone', { length: 30 }),
    guestToken: varchar('guest_token', { length: 64 }).unique(),
    rsvpStatus: rsvpStatusEnum('rsvp_status').notNull(),
    waitlistPosition: integer('waitlist_position'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
    promotedAt: timestamp('promoted_at', { withTimezone: true }),
    customAmountMinor: integer('custom_amount_minor'), // Absolute override (nullable)
    adjustmentMinor: integer('adjustment_minor').default(0).notNull(), // Relative +/- adjustment
    adjustmentReason: varchar('adjustment_reason', { length: 160 }),
    computedAmountDueMinor: integer('computed_amount_due_minor').default(0).notNull(),
    paymentStatus: paymentStatusEnum('payment_status').default('unpaid').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('session_participants_session_user_uidx')
      .on(table.sessionId, table.userId)
      .where(sql`${table.userId} IS NOT NULL`),
    index('session_participants_session_rsvp_idx').on(
      table.sessionId,
      table.rsvpStatus,
      table.waitlistPosition,
    ),
    index('session_participants_session_payment_idx').on(table.sessionId, table.paymentStatus),
  ],
)

// --- 7. Payment Submissions (Proof & Approval Audit Log) ---
export const paymentSubmissions = pgTable(
  'payment_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => sessionParticipants.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    submittedByUserId: uuid('submitted_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    amountPaidMinor: integer('amount_paid_minor').notNull(),
    paymentMethod: paymentMethodEnum('payment_method').notNull(),
    transactionRef: varchar('transaction_ref', { length: 120 }),
    receiptUrl: text('receipt_url'), // Storage key (e.g., receipts/{sessionId}/{uuid}.jpg)
    playerNote: text('player_note'),
    status: paymentSubmissionStatusEnum('status').default('pending').notNull(),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('payment_submissions_session_status_idx').on(table.sessionId, table.status),
    index('payment_submissions_participant_idx').on(table.participantId, table.createdAt),
  ],
)

// --- 8. In-App Notifications ---
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: notificationTypeEnum('type').notNull(),
    title: varchar('title', { length: 160 }).notNull(),
    body: text('body').notNull(),
    actionUrl: varchar('action_url', { length: 255 }).notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('notifications_user_read_idx').on(table.userId, table.isRead, table.createdAt)],
)

// --- 9. Web Push Subscriptions ---
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: varchar('user_agent', { length: 255 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (table) => [index('push_subscriptions_user_idx').on(table.userId)],
)

// --- 10. Mobile Push Tokens (Ready for Expo / FCM / APNs) ---
export const mobilePushTokens = pgTable(
  'mobile_push_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: pushPlatformEnum('platform').notNull(),
    token: text('token').notNull().unique(),
    deviceName: varchar('device_name', { length: 120 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (table) => [index('mobile_push_tokens_user_idx').on(table.userId)],
)
```

---

## 4. Critical Integrity & Transactional Rules

1. **Row-Level Lock on RSVP & Waitlist Mutations**:
   ```sql
   BEGIN;
   SELECT id, max_players, status FROM sessions WHERE id = $1 FOR UPDATE;
   -- Count current going participants
   -- Assign 'going' OR 'waitlist' with waitlist_position = COALESCE(MAX(waitlist_position), 0) + 1
   -- If a 'going' player drops out, promote MIN(waitlist_position) and renumber remaining queue
   COMMIT;
   ```
2. **At Most One Pending Payment Submission Per Participant**:
   Enforced in `payment.service.ts` (and optionally via a partial unique index `WHERE status = 'pending'` on `payment_submissions(participant_id)`) so double-tapping **"Submit Payment"** cannot create duplicate approval items.
3. **Waitlist Position Compaction**:
   Whenever a waitlisted player is promoted or leaves the waitlist, re-sequence remaining `rsvp_status = 'waitlist'` rows ordered by `waitlist_position ASC, joined_at ASC` so positions always stay contiguous (`1, 2, 3...`).
4. **Idempotent Recurring Generation**:
   The partial unique index `sessions_schedule_date_uidx` on `(schedule_id, session_date)` guarantees that even if the daily cron retries twice, it can never create duplicate sessions for the same date.
5. **Transactional `+ Add Court` & Waitlist Expansion**:
   Adding an extra court to an active session locks the parent `sessions` row (`SELECT ... FOR UPDATE`), inserts into `session_courts`, sets `sessions.total_court_cost_minor = SUM(session_courts.court_cost_minor)`, increments `sessions.max_players` by `added_player_slots` (when enabled), atomically promotes up to `added_player_slots` waitlisted participants in FIFO order (`waitlist_position ASC`), compacts the remaining waitlist, updates `sessions.status` (`'open'` vs `'full'`), and recalculates equal-split fees before committing.
6. **Court Snapshot Immutability**:
   `session_courts` copies `court_name`, `court_number`, `surface_type`, `address`, `maps_url`, and `court_cost_minor` at booking time. Updating or archiving a court in `courts` never mutates historical sessions or past payment calculations.
