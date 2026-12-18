# Product Requirements Document (PRD) — RacketPal

## 1. Problem Statement & Vision

Organizing casual or weekly badminton games with friends usually breaks down in messy group chats:
- People lose track of who is actually **In** vs **Out**, causing overbooked courts (e.g., 7 people show up for a 4-player court) or last-minute dropouts.
- Extra friends who want to join if someone cancels have no structured **waitlist** order.
- The organizer pays the court booking + shuttlecocks upfront and then chases everyone manually across WhatsApp and UPI apps, unsure who paid, who brought shuttlecocks for a discount, or which screenshot belongs to which date.

**RacketPal** solves this with one focused workflow:
1. Create a reusable badminton friend group (or a one-off session on a selected date).
2. Share an invite link with a fixed player limit and automatic waitlist.
3. Calculate each player's exact fee (fixed, equal split, or custom adjustment).
4. Let friends submit payment confirmation (with optional receipt screenshot / reference ID) and let the organizer approve or reject with one tap.

---

## 2. Target Personas

| Persona | Goals | Pain Points Solved |
| :--- | :--- | :--- |
| **Group Creator / Organizer** | Book a court for a date, fill exact slots (e.g., 4 or 8 players), collect money cleanly without awkward chasing | Automated waitlist, live payment tracker (`Paid` / `Pending Approval` / `Unpaid`), one-tap receipt verification, one-tap WhatsApp reminders |
| **Regular Group Member** | Join weekly badminton sessions quickly, know exact amount due, pay via UPI/cash, and confirm payment | Saved group membership, Web Push alerts for new sessions, instant "I Paid" submission with screenshot/ref ID |
| **Invited Friend (Guest via Link)** | Open a WhatsApp invite link, RSVP in seconds without heavy onboarding, see court location & UPI ID, confirm payment | Frictionless `/invite/[token]` page with guest RSVP token or 1-click sign-in |
| **Waitlisted Player** | Queue fairly when a session is full and know immediately if a spot opens up | Transparent queue position (`Waitlist #1`), instant auto-promotion + notification if someone cancels |

---

## 3. Functional Requirements (v1)

### FR-01: User Accounts & Organizer Payment Profile
- Users can sign up / sign in with **Email + Password** or **Google OAuth**.
- Users can configure their **Organizer Payment Profile**:
  - Default UPI ID (e.g., `rahul@okaxis`) or bank/payment instructions.
  - Display name, phone number (optional, used for WhatsApp links), and avatar.
- **Guest Quick-RSVP**: Friends opening a shareable session invite link can either sign in OR RSVP as a guest by entering their **Name** and optional **Phone**. The server issues a secure `guest_token` stored in `localStorage`/cookie so the guest can revisit the same session link to update their RSVP or submit payment confirmation. Guests can later convert/claim their participation upon creating an account.

### FR-02: Reusable Friend Groups & Saved Roster
- Any signed-in user can create a **Group** (e.g., *"Weekend Smashers"*):
  - Fields: `name`, `description`, `default_venue`, `default_max_players` (default `4`), `default_currency` (default `INR`), `default_payment_upi`, `default_payment_instructions`.
- **Group Roles**:
  - `admin` (Creator + promoted co-organizers): Can edit group settings, manage members, create/edit sessions, adjust player fees, approve/reject payments.
  - `member`: Can view group roster and sessions, RSVP, and submit their own payment proofs.
- **Saved Roster**:
  - Admins can invite friends to join the group via a **Group Invite Code/Link** (`/groups/join/[inviteCode]`).
  - When a new session is created inside a group, all group members receive an In-App + Web Push notification and can be quickly added/invited.

### FR-03: Badminton Session Creation & Recurring Weekly Schedules
- **One-Off Session Creation** (inside a group or standalone):
  - Required: `title`, `session_date`, `start_time`, `end_time`, `venue` (or selected saved court(s) from `courts`), `max_players` (positive integer, e.g., 4, 6, 8).
  - Optional: `courts[]` (1 or more saved/ad-hoc courts saved to `session_courts`), `court_details` (e.g., *"Court 2 & 3"*), `notes`, `pricing_mode`, `base_fee_minor` / `total_court_cost_minor` / `shuttle_cost_minor`, `payment_upi`, `payment_instructions` (pre-filled from group defaults or selected saved court).
  - Automatically generates a unique unguessable `invite_token` for sharing (`/invite/[token]`).
- **Recurring Weekly Sessions**:
  - Group admins can create a `recurring_schedule` (e.g., *Every Saturday, 07:00–09:00, PlayArena Court 4, max 8 players*) optionally linked to a saved `court_id` and `court_count`.
  - Configurable `auto_create_days_before` (default `5` days before the match date).
  - A daily Express `node-cron` task (with optional external cron endpoint) creates the upcoming session automatically (idempotent per `(schedule_id, session_date)`), notifies group members, and lets admins edit/cancel individual occurrences without altering the recurring template.
- **Session Lifecycle Statuses**:
  - `open`: Accepting `Going` RSVPs (confirmed count < `max_players`).
  - `full`: Confirmed count == `max_players`; new `Going` RSVPs enter `waitlist`.
  - `locked`: Organizer has locked the roster & final split amounts (no more self-service RSVP changes; payments remain open).
  - `completed`: Match played & archived.
  - `cancelled`: Match cancelled; all active participants are notified; any player with `payment_status = 'paid'` transitions to `refund_due`.

### FR-04: Shareable Invite Link, RSVP & Fixed-Cap Automatic Waitlist
- Every session has a public invite URL (`/invite/[token]`) displaying:
  - Date, time, venue/court, organizer name, confirmed slots (`e.g., 4 / 4 Filled — Waitlist Open`), player list, and estimated/exact cost per player.
- **RSVP Choices**:
  - `Going`
  - `Maybe` (does NOT reserve a slot)
  - `Can't Make It` (`declined`)
- **Fixed Team Member Limit & Automatic Waitlist Rules**:
  1. When a user clicks **Going**:
     - If `going_count < max_players`: Participant is saved as `rsvp_status = 'going'`, `waitlist_position = null`. If `going_count` now equals `max_players`, session status updates to `full`.
     - If `going_count >= max_players`: Participant is **automatically** saved as `rsvp_status = 'waitlist'` with `waitlist_position = max(waitlist_position) + 1` (FIFO order). The UI clearly informs them: *"Session is full (4/4). You are #1 on the waitlist and will be notified automatically if a spot opens."*
  2. **Automatic FIFO Waitlist Promotion**:
     - If a `going` player changes RSVP to `declined` or `maybe` (or is removed by the organizer) while session status is `open` or `full`:
       - The participant with the lowest `waitlist_position` is atomically promoted to `rsvp_status = 'going'`, `waitlist_position = null`, `promoted_at = now()`.
       - Remaining waitlist positions are compacted (`1, 2, 3...`).
       - The promoted player receives an instant **In-App + Web Push notification** (*"A spot opened up! You're confirmed for Saturday Badminton."*).
       - The organizer receives a notification of the swap.
  3. **Organizer Controls**:
     - Organizer can manually increase/decrease `max_players` (if increased, automatically promotes top N waitlisted players in FIFO order).
     - Organizer can manually promote a specific waitlisted player or move a player out of `going`.
  4. **Concurrency Safety**:
     - All RSVP mutations execute inside a PostgreSQL transaction locking the `sessions` row (`SELECT ... FOR UPDATE`) so two friends clicking **Going** on the last slot at the exact same millisecond cannot both become `going`.

### FR-05: Cost Splitting & Custom Per-Player Amounts
- All monetary values are stored in integer minor units (e.g., paise/cents: `₹250.00` = `25000`).
- **Pricing Modes**:
  1. `fixed_per_player`: Every `going` player owes `base_fee_minor` (e.g., `₹200` each regardless of headcount).
  2. `equal_split`: Total pool = `total_court_cost_minor + shuttle_cost_minor`. Whenever `session_courts` rows exist for the session, `total_court_cost_minor` automatically equals `SUM(session_courts.court_cost_minor)`. Divided across all `going` players who do NOT have an absolute `custom_amount_minor` override.
- **Per-Player Custom Amounts & Adjustments** (Organizer only):
  - **Relative Adjustment (`adjustment_minor` + `adjustment_reason`)**: Add a discount or surcharge on top of the calculated base share (e.g., `-₹50` for *"Brought 1 tube of shuttles"*, `+₹50` for *"Non-member guest fee"*).
  - **Absolute Custom Override (`custom_amount_minor` + `adjustment_reason`)**: Pin an exact amount for a specific player (e.g., `₹0` for birthday/free guest or `₹350` custom fee).
- **Equal-Split Formula with Overrides**:
  1. Start with `pool = total_court_cost_minor + shuttle_cost_minor`.
  2. Subtract the sum of `custom_amount_minor` for any `going` players with an absolute override (`remaining_pool = max(0, pool - fixed_overrides_sum)`).
  3. Let `N` = count of `going` players without an absolute override.
  4. Each non-overridden player gets `base_share = ceil(remaining_pool / N)` (or rounded to nearest currency unit, e.g., nearest ₹1 / 100 minor units, configurable; default: ceiling to nearest major unit so the organizer is never shortchanged).
  5. Apply each player's `adjustment_minor`: `computed_amount_due_minor = max(0, base_share + adjustment_minor)`.
- **Recalculation Guardrails**:
  - Waitlisted, `maybe`, and `declined` players have `computed_amount_due_minor = 0` and are excluded from equal splits.
  - When a player already has `payment_status = 'paid'`, changing the split displays a clear delta warning to the organizer rather than silently un-paying them (the organizer can explicitly unlock/re-request balance if needed).

### FR-06: Manual Payment Tracking & Confirmation Workflow
- **Viewing Payment Details (Player View)**:
  - Each `going` player sees a prominent **Payment Card** on the session page showing:
    - Exact amount due (plus breakdown if custom adjustment applies, e.g., *Base ₹200 − ₹50 Shuttle discount = ₹150*).
    - Organizer's UPI ID (with one-tap **Copy UPI ID** button and `upi://pay?...` deep link on mobile) and payment instructions.
    - Current payment badge: `Unpaid`, `Pending Approval`, `Paid`, `Rejected`, `Waived`, or `Refund Due`.
- **Submitting Payment Confirmation ("I Paid")**:
  - Player clicks **"I Paid — Notify Organizer"**.
  - Form inputs:
    - `amount_paid` (pre-filled with `computed_amount_due_minor`, editable if partial/custom)
    - `payment_method`: `UPI` | `Bank Transfer` | `Cash` | `Other`
    - `transaction_ref` (optional string, e.g., UTR / UPI Ref last 6–12 digits)
    - `receipt_file` (optional image upload: JPEG / PNG / WebP, max 5 MB)
    - `player_note` (optional text, e.g., *"Paid via GPay from Priya's account"*)
  - On submit:
    - Creates a `payment_submissions` record with `status = 'pending'`.
    - Updates `session_participants.payment_status = 'pending_approval'`.
    - Fires **In-App + Web Push notification** to the session creator / group admins.
    - Displays an optional **"Also Ping Organizer on WhatsApp"** button pre-filled with the payment confirmation summary!
- **Creator Review & Confirmation (Organizer View)**:
  - Session page displays a **Payment Ledger** with summary KPIs:
    - `Collected` (approved total) / `Pending Review` (count + total) / `Unpaid` (count + total).
  - Pending submissions appear at the top in an **Approval Queue** with thumbnail preview of any uploaded receipt screenshot, transaction ref ID, method, timestamp, and note.
  - Organizer actions:
    - **Approve**: Marks `payment_submissions.status = 'approved'`, sets `reviewed_by_user_id` and `reviewed_at`, sets `session_participants.payment_status = 'paid'`, and notifies the player (*"Your ₹200 payment for Saturday Badminton was confirmed!"*).
    - **Reject**: Requires a short `rejection_reason` (e.g., *"Screenshot shows wrong date"* or *"Not received yet"*). Marks `payment_submissions.status = 'rejected'`, sets `session_participants.payment_status = 'rejected'`, notifies the player with the reason, and re-enables the **"Resubmit Payment Proof"** button.
    - **Mark Paid Directly**: For cash or already-verified payments where the friend didn't click "I Paid", the organizer can click **"Mark Paid"** (records an auto-approved `payment_submissions` entry with `payment_method = 'cash'` or selected method).
    - **Waive Fee**: Organizer can mark a player `waived` (e.g., organizer's own spot or complimentary guest).

### FR-07: Notifications, WhatsApp Share & Web Push
- **In-App Notifications**: Bell icon with unread badge count, mark-as-read, mark-all-read, click-through to the exact session / approval drawer.
- **One-Tap WhatsApp & Copy-Message Share**:
  - **Invite Share**: Organizer shares formatted match invite + `/invite/[token]` link to WhatsApp group.
  - **Payment Confirmation Ping**: Friend optionally sends pre-formatted *"Hi [Creator], I paid ₹[Amount] for [Session] (Ref: [UTR]) — please confirm in RacketPal"* via WhatsApp.
  - **Payment Reminder**: Organizer sends a polite reminder listing unpaid players (or individual player reminder) with UPI ID & session link.
- **Web Push Notifications**:
  - Browser permission prompt banner for signed-in users (with graceful messaging for unsupported browsers / iOS Home Screen PWA requirement).
  - Delivered via `web-push` (VAPID) to `public/sw.js` for high-priority events: Waitlist Promoted, Payment Submitted (to Creator), Payment Approved/Rejected (to Player), Payment Reminder, and Session Cancelled.

### FR-08: Saved Courts Directory & Multi-Court Session Expansion
- **Saved Courts / Venues Directory (`/courts` & Group Courts Tab)**:
  - Organizers can save reusable courts (group-scoped or personal) with:
    - `name` (e.g., *"PlayArena Badminton"*)
    - `address` & clickable `maps_url` (Google Maps link)
    - `default_court_number` (e.g., *"Court 3"*)
    - `surface_type`: `Wooden` | `Synthetic` | `Cement` | `Other`
    - `hourly_rate_minor` & `currency`
    - `default_players_per_court` (e.g., `4` or `6`)
    - `notes` (e.g., *"Non-marking shoes required; parking behind Gate 2"*)
  - Groups can assign a `default_court_id` to auto-populate new sessions and recurring schedules.
  - When entering a brand-new court inside a session, organizers can check **"Save this court for reuse"** to add it to the directory simultaneously.
- **Dynamic "+ Add Court" Inside an Active Session**:
  - Sessions can hold **1 or more booked courts** (`session_courts`), supporting same-venue extra courts or staggered time slots (e.g., Court 3 booked 7:00–9:00 AM, Court 4 added 7:30–8:30 AM).
  - When the waitlist grows (`waitlist_count >= 2`), the organizer sees a smart suggestion banner (*"4 friends on waitlist — + Add another court?"*).
  - Clicking **"+ Add Court"** lets the organizer pick a saved court (or enter an ad-hoc court), specify `court_number`, `court_cost_minor` (auto-estimated from `hourly_rate_minor * duration`), and `added_player_slots` (defaulting to `default_players_per_court`), with a toggle to **auto-increase `max_players` & promote waitlisted players in FIFO order**.
  - On submit (in one PostgreSQL transaction):
    1. Adds the `session_courts` row (snapshotting name, surface, maps URL, times, cost).
    2. Recalculates `sessions.total_court_cost_minor = SUM(session_courts.court_cost_minor)`.
    3. Increments `sessions.max_players` by `added_player_slots` (if enabled) and auto-promotes top `N` waitlisted players in FIFO order.
    4. Recomputes `computed_amount_due_minor` for all `going` players.
    5. Sends `waitlist_promoted` (In-App + Web Push) to newly promoted players and optional `court_added` update.
- **Removing a Court Guardrail**:
  - Removing a court updates `total_court_cost_minor`. If the organizer also opts to reduce `max_players` and the resulting cap would be lower than current `going_count`, the API returns `409 COURT_SLOTS_IN_USE` until excess players are moved to waitlist or `max_players` is kept unchanged.

---

## 4. Edge Cases & Business Rules

| Scenario | Expected Behavior |
| :--- | :--- |
| **Paid player cancels RSVP** | Player moves to `declined`, top waitlisted player is promoted to `going`, and the cancelling player's `payment_status` automatically changes from `paid` -> `refund_due` (so the organizer sees an explicit "Refund Due" badge and can mark refund settled). |
| **Player with `pending_approval` cancels RSVP** | Pending submission is kept in audit history; organizer is notified to either reject or mark `refund_due`. |
| **Duplicate "I Paid" clicks** | Blocked while a participant already has a `pending` submission (`409 Conflict`). Player can only submit a new proof if their previous submission was `rejected` (or if unpaid). |
| **Organizer is also playing** | Creator can RSVP as `going` (occupying 1 of `max_players`) and mark themselves `waived` or `paid` so equal-split math accurately includes the organizer's share! |
| **Session locked (`status = 'locked'`)** | Friends cannot toggle RSVP (`403`), waitlist auto-promotion pauses, split amounts freeze, and players can still submit payment confirmations. |
| **Receipt file privacy** | Uploaded receipts are NOT exposed on public guessable URLs. They are served through an authenticated Express route (`/api/v1/receipts/:submissionId`) restricted strictly to the submitting participant and the session creator / group admins. |
| **Editing a saved court's hourly rate** | Only affects future sessions; past and active `session_courts` rows retain their booked snapshot cost & details so historical payment ledgers never shift unexpectedly. |
| **Removing an extra court with filled slots** | Rejected with `409 COURT_SLOTS_IN_USE` if shrinking `max_players` would drop below current `going_count`; organizer can keep `max_players` unchanged or manually move excess players back to waitlist first. |
| **Staggered-time second court** | Each `session_courts` row stores its own `start_time` & `end_time` (defaulting to the session window) so a 1-hour extra court inside a 2-hour session displays and prices accurately. |

---

## 5. Non-Functional Requirements

- **Mobile-First UX**: 90%+ of badminton coordination happens on phones right after opening a WhatsApp link. All core actions (RSVP, Copy UPI, Upload Screenshot, Approve Payment) must be thumb-friendly on 360px–430px viewports.
- **Performance**: Public invite page (`/invite/[token]`) SSR-rendered with Open Graph meta tags (`og:title`, `og:description`) so pasting the link into WhatsApp shows a rich preview (Match Date, Time, Venue, Slots Left).
- **Timezone Safety**: Store `session_date` (`DATE`), `start_time`/`end_time` (`TIME`), and IANA `timezone` (e.g., `Asia/Kolkata`) explicitly so recurring weekly sessions don't drift across DST or server UTC offsets.
- **Auditability**: Every payment submission, approval, and rejection is preserved in `payment_submissions` (append-only review history; never overwritten).

---

## 6. Out of Scope for v1 (Future v2 Roadmap)

- Automated online payment gateways (Razorpay / Stripe Checkout).
- Matchmaking / court rotation / badminton scorekeeping & ELO leaderboards.
- Multi-session wallet / running group credit ledger (auto-applying refunds to next week's game).
- Native iOS/Android mobile apps (`apps/mobile`, e.g., Expo / React Native) consuming the exact same Express `/api/v1/*` API, JWT auth, and `mobile_push_tokens`.
