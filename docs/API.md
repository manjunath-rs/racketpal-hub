# REST API Specification — RacketPal (Express 5 • `/api/v1`)

All endpoints are served by the standalone **Express 5 + TypeScript** backend (`apps/api`) under the versioned base path **`/api/v1`** so the **Nuxt 4 web app** (`apps/web`) and future **mobile app** (`apps/mobile`) share the exact same contract. Request bodies, queries, and params are validated with **Zod** schemas imported from `@racketpal/shared`.

---

## 1. Conventions, Auth & Error Format

### Dual-Mode Authentication (Web + Mobile + Guest)
- **Web Clients (`apps/web`)**: HTTP-only, `Secure`, `SameSite=Lax` cookies (`rp_access`, `rp_refresh`) sent automatically with `credentials: 'include'`.
- **Mobile & API Clients (`apps/mobile`)**: `Authorization: Bearer <accessToken>` header, with refresh tokens stored in OS Keychain / SecureStore and rotated via `POST /api/v1/auth/refresh`.
- **Guest Participants (Web & Mobile)**: `X-Guest-Token: <guest_token>` header (also mirrored in cookie `rp_guest_<sessionId>` on web).

### Money & Date Formats
- **Money**: Integer minor units (`*_minor`, e.g., `20000` = ₹200.00).
- **Dates**: ISO calendar date `YYYY-MM-DD`; times `HH:mm` (24-hour); timestamps ISO 8601 UTC (`2026-12-20T01:30:00.000Z`).

### Standard Express JSON Error Response
```json
{
  "error": {
    "code": "PAYMENT_ALREADY_PENDING",
    "message": "You already have a payment submission awaiting organizer approval.",
    "details": null
  }
}
```

| Error Code | HTTP | Meaning |
| :--- | :---: | :--- |
| `UNAUTHORIZED` | 401 | Missing, expired, or invalid JWT / refresh token / guest token |
| `FORBIDDEN` | 403 | Caller lacks organizer/admin or resource ownership permission |
| `NOT_FOUND` | 404 | Group, court, session, invite token, or submission not found |
| `SESSION_LOCKED` | 409 | Cannot change RSVP because session is `locked`, `completed`, or `cancelled` |
| `COURT_SLOTS_IN_USE` | 409 | Cannot shrink `max_players` when removing a court because confirmed `going` players exceed the new cap |
| `PAYMENT_ALREADY_PENDING` | 409 | Participant already has an unreviewed `pending` payment submission |
| `INVALID_FILE_TYPE` | 400 | Receipt upload is not JPEG, PNG, or WebP |
| `FILE_TOO_LARGE` | 413 | Receipt upload exceeds 5 MB |
| `VALIDATION_ERROR` | 422 | Zod request validation failed (`details` includes field errors) |
| `RATE_LIMITED` | 429 | Too many requests to auth or upload endpoints |

---

## 2. Health, Auth & Profile Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Public | Liveness & PostgreSQL connectivity probe (`{ status: 'ok', db: 'up' }`) |
| `POST` | `/api/v1/auth/register` | Public | Create account (`name`, `email`, `password`, optional `phone`); sets cookies + returns `{ accessToken, refreshToken, expiresIn, user }` |
| `POST` | `/api/v1/auth/login` | Public | Sign in with `email` + `password`; issues access + rotating refresh token |
| `POST` | `/api/v1/auth/google` | Public | Verify Google ID token (supports both Web OAuth & Mobile Google Sign-In) and issue RacketPal JWT + refresh token |
| `POST` | `/api/v1/auth/refresh` | Refresh Token | Rotate refresh token (from `rp_refresh` cookie or JSON body `{ refreshToken }`) and issue fresh JWT access token |
| `POST` | `/api/v1/auth/logout` | User | Revoke current refresh token and clear auth cookies |
| `POST` | `/api/v1/auth/logout-all` | User | Revoke all active refresh tokens across all web & mobile devices |
| `GET` | `/api/v1/auth/me` | User | Get current user profile & unread notification count |
| `PATCH` | `/api/v1/auth/me` | User | Update `name`, `phone`, `defaultPaymentUpi`, `defaultPaymentNote` |
| `POST` | `/api/v1/auth/claim-guest` | User | Attach guest `session_participants` rows (`guestTokens[]`) to signed-in `user_id` |

---

## 3. Groups & Saved Roster Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/groups` | User | List all groups the user belongs to (with member count & next session) |
| `POST` | `/api/v1/groups` | User | Create group (`name`, `description`, `defaultCourtId?`, `defaultVenue`, `defaultMaxPlayers`, `defaultCurrency`, `defaultPaymentUpi`, `defaultPaymentInstructions`); auto-adds creator as `admin` |
| `GET` | `/api/v1/groups/:id` | Member | Get group details, saved roster (`group_members`), saved courts, upcoming sessions, and active recurring schedules |
| `PATCH` | `/api/v1/groups/:id` | Group Admin | Update group settings / default court / default UPI / default max players |
| `DELETE` | `/api/v1/groups/:id` | Group Admin | Delete group (historical sessions retain data with `group_id = null`) |
| `POST` | `/api/v1/groups/join/:inviteCode` | User | Join a group using its shareable `inviteCode` |
| `PATCH` | `/api/v1/groups/:id/members/:memberId` | Group Admin | Promote/demote role (`admin` / `member`) or update nickname |
| `DELETE` | `/api/v1/groups/:id/members/:memberId` | Group Admin / Self | Remove member or leave group |

---

## 3b. Saved Courts Directory Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/courts` | User | List saved courts accessible to the user (personal + group courts; filter by `?groupId=&surfaceType=&includeArchived=false`) |
| `POST` | `/api/v1/courts` | User / Group Admin | Create a saved court (`name`, `groupId?`, `address?`, `mapsUrl?`, `defaultCourtNumber?`, `surfaceType`, `hourlyRateMinor`, `currency`, `defaultPlayersPerCourt`, `notes?`) |
| `PATCH` | `/api/v1/courts/:courtId` | Creator / Group Admin | Edit saved court details (does not alter past `session_courts` snapshots) |
| `DELETE` | `/api/v1/courts/:courtId` | Creator / Group Admin | Soft-archive (`isArchived = true`) so past sessions keep intact metadata |

### Example: `POST /api/v1/courts` Request
```json
{
  "groupId": "8f2b9f00-1111-4444-8888-aaaaaaaaaaaa",
  "name": "PlayArena Badminton",
  "address": "Sarjapur Road, Bengaluru",
  "mapsUrl": "https://maps.google.com/?q=PlayArena+Badminton",
  "defaultCourtNumber": "Court 3",
  "surfaceType": "wooden",
  "hourlyRateMinor": 50000,
  "currency": "INR",
  "defaultPlayersPerCourt": 6,
  "notes": "Non-marking gum-sole shoes mandatory."
}
```

---

## 4. Recurring Weekly Schedules Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/groups/:id/schedules` | Member | List recurring weekly rules for a group |
| `POST` | `/api/v1/groups/:id/schedules` | Group Admin | Create weekly schedule (`title`, `courtId?`, `courtCount`, `dayOfWeek` 0–6, `startTime`, `endTime`, `timezone`, `venue`, `courtDetails`, `maxPlayers`, `pricingMode`, cost fields, `autoCreateDaysBefore`) |
| `PATCH` | `/api/v1/groups/:id/schedules/:scheduleId` | Group Admin | Pause/resume (`isActive`) or edit rule |
| `DELETE` | `/api/v1/groups/:id/schedules/:scheduleId` | Group Admin | Delete recurring rule (keeps already generated sessions) |
| `POST` | `/api/v1/internal/cron/recurring` | Cron Secret (`X-Cron-Secret`) | Trigger `recurring.service.ts` (for external cron platforms if in-process `node-cron` is disabled) |

---

## 5. Sessions & Public Shareable Invite Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/sessions` | User | List upcoming & past sessions where user is creator or participant (filter by `status`, `groupId`) |
| `POST` | `/api/v1/sessions` | User | Create a badminton session (optional `groupId` and `courts[]`). Generates `inviteToken`. Optionally auto-adds creator as `going` + `waived`. |
| `GET` | `/api/v1/sessions/:id` | Participant / Admin | Full session details, **booked courts (`session_courts`)**, confirmed roster, waitlist queue, pricing breakdown, payment summary KPIs, and pending approval queue (admin only) |
| `PATCH` | `/api/v1/sessions/:id` | Session Admin | Update date, time, venue, `maxPlayers` (auto-promotes waitlist if increased!), pricing config, payment UPI, or `status` (`open`, `locked`, `completed`, `cancelled`) |
| `GET` | `/api/v1/invites/:token` | Public | Public data for `/invite/[token]` (fetched by Nuxt SSR for OG tags & by Mobile deep links): session metadata, booked courts + Maps links, slot counts (`goingCount` / `maxPlayers`), waitlist count, masked/public player display names, and caller's own participation if authenticated or carrying `X-Guest-Token` |

### Example: `POST /api/v1/sessions` Request
```json
{
  "groupId": "8f2b9f00-1111-4444-8888-aaaaaaaaaaaa",
  "title": "Saturday Morning Smash",
  "sessionDate": "2026-12-20",
  "startTime": "07:00",
  "endTime": "09:00",
  "timezone": "Asia/Kolkata",
  "venue": "PlayArena Badminton",
  "courtDetails": "Court 3",
  "maxPlayers": 6,
  "pricingMode": "equal_split",
  "courts": [
    {
      "courtId": "c-playarena-01",
      "courtName": "PlayArena Badminton",
      "courtNumber": "Court 3",
      "surfaceType": "wooden",
      "courtCostMinor": 100000,
      "addedPlayerSlots": 6
    }
  ],
  "totalCourtCostMinor": 100000,
  "shuttleCostMinor": 20000,
  "currency": "INR",
  "paymentUpi": "rahul@okaxis",
  "paymentInstructions": "Pay via GPay/PhonePe and attach screenshot.",
  "creatorIsPlaying": true
}
```

---

## 5b. Session Courts ("+ Add Court") Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/sessions/:id/courts` | Session Admin | Add an extra court to an active session (`courtId?`, `courtName`, `courtNumber?`, `surfaceType`, `address?`, `mapsUrl?`, `startTime?`, `endTime?`, `courtCostMinor`, `addedPlayerSlots`, `expandMaxPlayers: boolean`, `saveToDirectory?: boolean`). Atomically expands `maxPlayers`, updates `totalCourtCostMinor`, auto-promotes FIFO waitlisted players, and recalculates equal splits. |
| `PATCH` | `/api/v1/sessions/:id/courts/:sessionCourtId` | Session Admin | Edit a booked court's number, time window, or cost (recalculates `totalCourtCostMinor` & equal split) |
| `DELETE` | `/api/v1/sessions/:id/courts/:sessionCourtId` | Session Admin | Remove a booked court (`?reduceMaxPlayers=true|false`). Fails with `409 COURT_SLOTS_IN_USE` if shrinking `maxPlayers` drops below current `going` count. |

### Example: `POST /api/v1/sessions/:id/courts` Request & Response
```json
// Request
{
  "courtId": "c-playarena-01",
  "courtName": "PlayArena Badminton",
  "courtNumber": "Court 4",
  "surfaceType": "wooden",
  "startTime": "07:00",
  "endTime": "09:00",
  "courtCostMinor": 100000,
  "addedPlayerSlots": 4,
  "expandMaxPlayers": true,
  "saveToDirectory": false
}
```
```json
// Response (201 Created)
{
  "sessionCourt": {
    "id": "sc-002",
    "courtName": "PlayArena Badminton",
    "courtNumber": "Court 4",
    "surfaceType": "wooden",
    "courtCostMinor": 100000,
    "addedPlayerSlots": 4
  },
  "sessionSummary": {
    "status": "open",
    "maxPlayers": 10,
    "goingCount": 8,
    "waitlistCount": 0,
    "totalCourtCostMinor": 200000
  },
  "promotedParticipants": [
    { "id": "p-007", "displayName": "Deepak" },
    { "id": "p-008", "displayName": "Neha" }
  ]
}
```

---

## 6. RSVP & Fixed-Cap Waitlist Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/sessions/:id/rsvp` | Public / User / Guest | Submit or change RSVP (`action: 'going' | 'maybe' | 'declined'`, plus `guestName` & optional `guestPhone` for guests) |
| `POST` | `/api/v1/sessions/:id/waitlist/:participantId/promote` | Session Admin | Manually promote a waitlisted participant to `going` (optionally expanding `maxPlayers` if full) |
| `DELETE` | `/api/v1/sessions/:id/participants/:participantId` | Session Admin | Remove a participant from the session (triggers FIFO waitlist promotion if they were `going`) |

### Example: `POST /api/v1/sessions/:id/rsvp` Response (Waitlisted)
```json
{
  "participant": {
    "id": "p-007",
    "rsvpStatus": "waitlist",
    "waitlistPosition": 1,
    "computedAmountDueMinor": 0,
    "paymentStatus": "unpaid"
  },
  "guestToken": "g_93f81c2e7b...",
  "sessionSummary": {
    "status": "full",
    "goingCount": 6,
    "maxPlayers": 6,
    "waitlistCount": 1
  },
  "promotedParticipantId": null
}
```

---

## 7. Pricing & Custom Per-Player Amount Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `PATCH` | `/api/v1/sessions/:id/participants/:participantId/amount` | Session Admin | Set absolute `customAmountMinor` OR relative `adjustmentMinor` (e.g., `-5000` for shuttlecocks, `+5000` guest surcharge) + `adjustmentReason`; recalculates equal split across `going` players |
| `POST` | `/api/v1/sessions/:id/pricing/recalculate` | Session Admin | Force recalculation of all `going` participants' `computedAmountDueMinor` |

### Example: `PATCH /api/v1/sessions/:id/participants/:participantId/amount`
```json
{
  "customAmountMinor": null,
  "adjustmentMinor": -5000,
  "adjustmentReason": "Brought 1 tube of feather shuttlecocks"
}
```

---

## 8. Payment Proof Submission & Creator Approval Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/uploads/receipt` | Participant / Admin | `multipart/form-data` (`file`, `sessionId`) parsed via `multer` -> validates magic bytes & ≤ 5 MB, stores privately, returns `{ storageKey }` |
| `POST` | `/api/v1/sessions/:id/payments` | Participant | Submit **"I Paid"** confirmation (`amountPaidMinor`, `paymentMethod`, optional `transactionRef`, optional `receiptUrl` storageKey, optional `playerNote`). Sets `paymentStatus = 'pending_approval'` and notifies creator. |
| `GET` | `/api/v1/receipts/:submissionId` | Owner / Session Admin | Authenticated receipt image stream or 60s pre-signed download redirect |
| `POST` | `/api/v1/payments/:submissionId/approve` | Session Admin | Approve payment -> `submission.status = 'approved'`, `participant.paymentStatus = 'paid'`, notifies player |
| `POST` | `/api/v1/payments/:submissionId/reject` | Session Admin | Reject payment (`rejectionReason` required) -> `submission.status = 'rejected'`, `participant.paymentStatus = 'rejected'`, notifies player to resubmit |
| `POST` | `/api/v1/sessions/:id/participants/:participantId/mark-paid` | Session Admin | Directly mark participant `paid` (e.g. cash paid at court; creates auto-approved `payment_submissions` audit entry) |
| `POST` | `/api/v1/sessions/:id/participants/:participantId/waive` | Session Admin | Mark participant `waived` (also used to settle `refund_due`) |
| `POST` | `/api/v1/sessions/:id/payments/remind` | Session Admin | Send In-App + Push payment reminder to all `unpaid`/`rejected` going players (or specific `participantIds[]`) |

### Example: `POST /api/v1/sessions/:id/payments` Request
```json
{
  "amountPaidMinor": 15000,
  "paymentMethod": "upi",
  "transactionRef": "435289102345",
  "receiptUrl": "receipts/sess-123/c9a1e042.jpg",
  "playerNote": "Paid via GPay"
}
```

### Example: `POST /api/v1/payments/:submissionId/reject` Request
```json
{
  "rejectionReason": "UPI reference not visible in screenshot; please re-upload full receipt."
}
```

---

## 9. Notifications, Web Push & Mobile Push Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/notifications` | User | List user notifications (`?unreadOnly=true&limit=30`) + `unreadCount` |
| `PATCH` | `/api/v1/notifications/:id/read` | User | Mark single notification as read |
| `POST` | `/api/v1/notifications/read-all` | User | Mark all notifications as read |
| `GET` | `/api/v1/push/vapid-public-key` | Public | Returns `{ publicKey }` for browser `PushManager.subscribe()` |
| `POST` | `/api/v1/push/subscribe` | User | Save/upsert Web Push `push_subscriptions` (`endpoint`, `keys.p256dh`, `keys.auth`) |
| `DELETE` | `/api/v1/push/subscribe` | User | Remove a browser push subscription (`endpoint`) |
| `POST` | `/api/v1/push/mobile-token` | User | Save/upsert native mobile push token (`platform: 'expo' | 'fcm' | 'apns'`, `token`, `deviceName?`) |
| `DELETE` | `/api/v1/push/mobile-token` | User | Remove mobile push token on mobile logout (`token`) |
