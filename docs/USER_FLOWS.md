# User Flows, State Machines & UI Wireframes — RacketPal

This document defines the exact lifecycles, interaction sequences, and mobile-first screens required to implement RacketPal.

---

## 1. Core State Machines

### 1.1 RSVP & Fixed-Cap Waitlist State Machine

```mermaid
stateDiagram-v2
    [*] --> Invited: Opens Invite Link or Group Session

    Invited --> Going: Clicks Going (going_count < max_players)
    Invited --> Waitlist: Clicks Going (going_count >= max_players)
    Invited --> Maybe: Clicks Maybe
    Invited --> Declined: Clicks Can't Make It

    Maybe --> Going: Clicks Going (slot available)
    Maybe --> Waitlist: Clicks Going (session full)
    Maybe --> Declined: Clicks Can't Make It

    Declined --> Going: Clicks Going (slot available)
    Declined --> Waitlist: Clicks Going (session full)

    Waitlist --> Going: Auto-Promoted FIFO (when a Going player cancels)\nOR Organizer Promotes
    Waitlist --> Declined: Leaves Waitlist

    Going --> Declined: Cancels RSVP (triggers FIFO waitlist promotion)
    Going --> Maybe: Downgrades to Maybe (triggers FIFO waitlist promotion)
```

### 1.2 Payment Confirmation State Machine

```mermaid
stateDiagram-v2
    [*] --> Unpaid: Confirmed as Going (amount_due > 0)
    [*] --> Waived: Organizer Waives Fee (or amount_due == 0)

    Unpaid --> PendingApproval: Friend clicks I Paid (submits ref/receipt)
    Unpaid --> Paid: Organizer marks Cash/Direct Paid
    Unpaid --> Waived: Organizer Waives Fee

    PendingApproval --> Paid: Organizer clicks Approve
    PendingApproval --> Rejected: Organizer clicks Reject (with reason)

    Rejected --> PendingApproval: Friend resubmits payment proof
    Rejected --> Paid: Organizer marks Paid directly

    Paid --> RefundDue: Player cancels RSVP OR Session cancelled
    RefundDue --> Waived: Organizer marks Refund Settled
```

---

## 2. End-to-End Sequence Diagram

### 2.1 Invite -> RSVP / Waitlist -> Payment Proof -> Creator Approval

```mermaid
sequenceDiagram
    actor Creator as Group Creator
    participant App as Express 5 API (/api/v1)
    participant DB as PostgreSQL (Drizzle)
    participant Push as Web Push / In-App
    actor Friend as Invited Friend
    actor Extra as Extra Friend (Waitlist)

    Creator->>App: Create Session (date, max_players=4, UPI ID, fee)
    App->>DB: Insert session + generate invite_token
    App-->>Creator: Show Shareable Link + WhatsApp Button
    Creator->>Friend: Share /invite/{token} on WhatsApp

    Friend->>App: Open /invite/{token} & Click "Going"
    App->>DB: TX: SELECT session FOR UPDATE -> going_count < 4
    App->>DB: Insert participant (rsvp_status='going', payment_status='unpaid')
    App-->>Friend: Confirmed Spot (4/4) + Show Amount Due & UPI ID

    Extra->>App: Open /invite/{token} & Click "Going"
    App->>DB: TX: SELECT session FOR UPDATE -> going_count == 4
    App->>DB: Insert participant (rsvp_status='waitlist', waitlist_position=1)
    App-->>Extra: "Session Full — You are #1 on Waitlist"

    Note over Friend: Friend pays via UPI / GPay externally

    Friend->>App: Click "I Paid" + Upload Receipt + Enter Ref ID
    App->>DB: Insert payment_submission (status='pending')\nUpdate participant (payment_status='pending_approval')
    App->>Push: Notify Creator ("Friend submitted ₹200 payment proof")
    App-->>Friend: Status: "Pending Creator Approval" + Optional WhatsApp Ping

    Creator->>App: Open Approval Queue -> View Receipt -> Click "Approve"
    App->>DB: Update payment_submission (status='approved')\nUpdate participant (payment_status='paid')
    App->>Push: Notify Friend ("Payment confirmed by Creator!")
    App-->>Creator: Ledger updated (Paid +₹200)
```

---

## 3. Waitlist Auto-Promotion Flow

```mermaid
sequenceDiagram
    actor PlayerA as Confirmed Player (Going)
    participant App as Express 5 API (/api/v1)
    participant DB as PostgreSQL
    participant Push as Web Push / In-App
    actor PlayerW1 as Waitlist #1
    actor Creator as Group Creator

    PlayerA->>App: Change RSVP to "Can't Make It"
    App->>DB: BEGIN TX & SELECT session FOR UPDATE
    App->>DB: Update PlayerA -> rsvp_status='declined'\n(if paid -> payment_status='refund_due')
    App->>DB: Find lowest waitlist_position -> PlayerW1
    App->>DB: Update PlayerW1 -> rsvp_status='going', waitlist_position=NULL, promoted_at=NOW()
    App->>DB: Re-index remaining waitlist positions (2->1, 3->2)
    App->>DB: Recalculate equal split (if applicable)
    App->>DB: COMMIT
    App->>Push: Notify PlayerW1 ("Spot opened! You're in for Saturday Badminton")
    App->>Push: Notify Creator ("PlayerA dropped out; PlayerW1 promoted from waitlist")
```

---

## 3.1 Dynamic "+ Add Court" -> Auto-Promote Waitlist Flow

```mermaid
sequenceDiagram
    actor Creator as Group Creator
    participant App as Express 5 API (/api/v1)
    participant DB as PostgreSQL
    participant Push as Web Push / In-App
    actor W1 as Waitlist #1 (Deepak)
    actor W2 as Waitlist #2 (Neha)

    Note over Creator,App: Session 6/6 Full • 2 friends on Waitlist
    Creator->>App: Click "+ Add Court" (Court 4, ₹600, +4 slots, autoPromote=true)
    App->>DB: BEGIN TX & SELECT session FOR UPDATE
    App->>DB: INSERT session_courts (snapshot court details + cost)
    App->>DB: Update session: total_court_cost += ₹600, max_players = 10, status = 'open'
    App->>DB: Promote Waitlist #1 (Deepak) & #2 (Neha) -> rsvp_status='going'
    App->>DB: Recalculate equal_split across all 8 Going players
    App->>DB: COMMIT
    App->>Push: Notify Deepak & Neha ("New court added! You're confirmed for Saturday Badminton")
    App-->>Creator: Updated Session (8/10 Confirmed • 2 Courts Booked)
```

---

## 4. Web Screen Inventory & Route Map (`apps/web/app/pages/`)

| Route | Auth | Purpose |
| :--- | :--- | :--- |
| `/` | Optional | Landing page (logged out) OR **Dashboard** (logged in): Upcoming sessions, Action Required (unpaid sessions & pending approvals), Quick Create button |
| `/login` & `/register` | Public | Email/Password + Google OAuth sign-in/sign-up |
| `/courts` | Auth | **Saved Courts Directory**: Add, edit, archive reusable badminton courts/venues (Maps link, surface type, hourly rate, default players/court) |
| `/groups` | Auth | List of reusable friend groups user created or belongs to |
| `/groups/[id]` | Auth (Member) | Group header, upcoming sessions, saved member roster, **Saved Courts tab**, group invite link, recurring schedules tab |
| `/groups/join/[code]` | Auth / Guest | Join a saved friend group via shareable group invite link |
| `/sessions/new` | Auth | Create a one-off badminton session (optional group selector, **pick saved court(s) or add new court**, date/time, `max_players`, pricing mode, payment details) |
| `/sessions/[id]` | Auth / Guest Token | Main **Session Hub**: Booked Courts list (+ **Add Court** CTA), RSVP bar, Confirmed Players, Waitlist Queue, Cost & Payment Ledger, Approval Queue (Creator) / Payment Card (Player) |
| `/invite/[token]` | Public (SSR) | Shareable invite page with rich OG tags, quick RSVP (account or guest), live slots counter, waitlist indicator |
| `/notifications` | Auth | Chronological In-App notification feed with unread markers and deep links |
| `/settings` | Auth | Profile, Default UPI / Payment Instructions, Web Push Notifications toggle |

---

## 5. Key Mobile-First UI Wireframes

### 5.1 Public Invite & RSVP Page (`/invite/[token]`)

```text
+------------------------------------------+
|  🏸 RacketPal                  [Sign In] |
+------------------------------------------+
|  SATURDAY MORNING SMASH                  |
|  📅 Sat, 20 Dec 2026 • 7:00 – 9:00 AM    |
|  📍 PlayArena, Court 3 & 4               |
|  👤 Organized by Rahul                   |
|                                          |
|  [  6 / 6 Confirmed  •  WAITLIST OPEN  ] |
|  💰 ₹200 / player (Equal split)          |
+------------------------------------------+
|  Your RSVP:                              |
|  [  Join Waitlist (#2)  ]                |
|  [ Maybe ]   [ Can't Make It ]           |
|  (Guest? Enter Name + Phone below)       |
+------------------------------------------+
|  CONFIRMED PLAYERS (6/6)                 |
|  1. Rahul (Host)            [Waived]     |
|  2. Arjun                   [Paid ✓]     |
|  3. Priya                   [Pending ⏳]  |
|  4. Karthik                 [Unpaid]     |
|  5. Sneha                   [Paid ✓]     |
|  6. Vikram (Guest +₹50)     [Unpaid]     |
+------------------------------------------+
|  WAITLIST (1)                            |
|  #1. Deepak (joined 2h ago)              |
+------------------------------------------+
```

### 5.2 Player Payment Card & "I Paid" Drawer (`/sessions/[id]`)

```text
+------------------------------------------+
|  💳 YOUR PAYMENT DUE                     |
|  Amount: ₹150                            |
|  (Base ₹200 − ₹50 Brought shuttlecocks)  |
|                                          |
|  Pay to Rahul:                           |
|  UPI: rahul@okaxis        [Copy] [UPI ↗] |
|  Note: "Mention your name in UPI remark" |
|                                          |
|  Status: [ UNPAID ]                      |
|  [    I Paid — Inform Organizer    ]     |
+------------------------------------------+

--- Clicking "I Paid" opens Bottom Drawer ---

+------------------------------------------+
|  Confirm Your Payment                [X] |
+------------------------------------------+
|  Amount Paid (₹): [ 150                ] |
|  Method: [UPI] [Bank] [Cash] [Other]     |
|  Transaction Ref / UTR (optional):       |
|  [ 435289102345                        ] |
|  Receipt Screenshot (optional, max 5MB): |
|  [ 📎 Upload Screenshot / Take Photo   ] |
|  Note for Organizer (optional):          |
|  [ Paid via GPay                       ] |
|                                          |
|  [     Submit Payment Confirmation     ] |
+------------------------------------------+

--- After Submit ---

+------------------------------------------+
|  ⏳ Payment Submitted for Approval!      |
|  Rahul has been notified in RacketPal.   |
|                                          |
|  [ 💬 Also Notify Rahul on WhatsApp ]    |
|  [ Done ]                                |
+------------------------------------------+
```

### 5.3 Organizer Approval Queue & Cost Adjustments (`/sessions/[id]` — Host View)

```text
+------------------------------------------+
|  📊 PAYMENT SUMMARY                      |
|  Collected: ₹400 | Pending: ₹350 | Due: ₹400
|  [ Share Invite 💬 ]  [ Remind Unpaid 💬 ]|
+------------------------------------------+
|  🔔 PENDING APPROVALS (2)                |
|  +------------------------------------+  |
|  | Priya • ₹200 • UPI                 |  |
|  | Ref: 435289102345 • 5m ago         |  |
|  | [🖼️ View Receipt] "Paid via GPay"  |  |
|  | [ ✓ Approve ]   [ ✕ Reject ]       |  |
|  +------------------------------------+  |
+------------------------------------------+
|  ROSTER & CUSTOM AMOUNTS                 |
|  • Karthik   ₹200  [Unpaid]   [Edit ₹]   |
|                               [Mark Paid]|
|  • Vikram    ₹250  [Unpaid]   [Edit ₹]   |
|    ↳ +₹50 Guest fee                      |
+------------------------------------------+
```

### 5.4 Booked Courts & "+ Add Court" Drawer (`/sessions/[id]` & `/courts`)

```text
+------------------------------------------+
|  🏟️ BOOKED COURTS (1)      [+ Add Court] |
|  • PlayArena — Court 3 (Wooden)          |
|    7:00–9:00 AM • ₹1,000 • 6 slots [Map↗]|
|                                          |
|  💡 3 friends on Waitlist!               |
|  [  + Add Another Court & Promote Them ] |
+------------------------------------------+

--- Clicking "+ Add Court" opens Drawer ---

+------------------------------------------+
|  Add Court to Session                [X] |
+------------------------------------------+
|  Select Saved Court:                     |
|  [ PlayArena Badminton (Wooden)      ▼ ] |
|  (or [+ Enter New Court Details])        |
|                                          |
|  Court Number:   [ Court 4             ] |
|  Time Slot:      [ 07:00 ] to [ 09:00  ] |
|  Court Cost (₹): [ 1000                ] |
|  Add Slots:      [ +4 players          ] |
|  [✓] Auto-increase max players (6 -> 10) |
|      & promote 3 waitlisted players      |
|  [ ] Save new court to group directory   |
|                                          |
|  Preview: Deepak (#1), Neha (#2),        |
|  Rohan (#3) will be confirmed instantly! |
|  [       Add Court & Update Split      ] |
+------------------------------------------+
```

---

## 6. Key UX Principles

1. **Zero Friction on Invite Links**: Show full session info immediately before requiring login. Allow guest RSVP with just a Name (and optional phone), while encouraging 1-tap Google login for Web Push & cross-device access.
2. **Clear Waitlist Transparency**: Never silently drop a player or show a generic error when a session is full. Change the primary CTA to **"Join Waitlist (#N)"** with a clear explanation of automatic FIFO promotion.
3. **Instant Visual Payment Status**: Use consistent semantic badge colors everywhere:
   - `paid` -> Emerald Green (`✓ Paid`)
   - `pending_approval` -> Amber (`⏳ Pending Approval`)
   - `unpaid` -> Slate/Red (`Unpaid`)
   - `rejected` -> Rose Red (`✕ Rejected — Resubmit`)
   - `waived` -> Neutral Gray (`Waived`)
   - `refund_due` -> Purple (`↺ Refund Due`)
