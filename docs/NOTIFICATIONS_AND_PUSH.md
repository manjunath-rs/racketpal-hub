# Notifications, WhatsApp Share & Web Push Guide — RacketPal

RacketPal combines three complementary notification channels so nobody misses a waitlist promotion or payment confirmation:
1. **In-App Notifications** (always on for signed-in users, persisted in PostgreSQL).
2. **Web Push Notifications** (instant mobile/desktop lock-screen alerts via VAPID + Service Worker).
3. **One-Tap WhatsApp / Copy-Message Share** (zero-cost `wa.me` deep links for group chat coordination and instant payment pings).

---

## 1. Notification Event Matrix

| Event (`notification_type`) | Trigger | Recipient(s) | In-App | Web Push | WhatsApp Share CTA |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `session_invite` | New session created (manual or recurring) | Group members | Yes | Yes | Organizer shares invite link to group |
| `rsvp_update` | Confirmed player drops out | Session creator / group admins | Yes | Optional | — |
| `waitlist_joined` | Player tries `Going` when session is full | Waitlisted player | Yes | No (immediate UI feedback) | — |
| `waitlist_promoted` | Spot opens (cancellation OR `+ Add Court`) -> top waitlisted player(s) promoted to `going` | Promoted player(s) + Session creator | Yes | **Yes (High)** | Optional organizer ping |
| `court_added` | Organizer adds an extra court to an active session | Existing `going` players (optional toggle) | Yes | Optional | Updated multi-court invite share |
| `payment_submitted` | Friend clicks **"I Paid"** with proof/ref | Session creator / group admins | Yes | **Yes (High)** | Friend sees **"Also Ping Organizer on WhatsApp"** button |
| `payment_approved` | Creator clicks **Approve** on payment | Paying player | Yes | **Yes (High)** | — |
| `payment_rejected` | Creator clicks **Reject** with reason | Paying player | Yes | **Yes (High)** | — |
| `payment_reminder` | Creator triggers reminder for unpaid players | Unpaid / rejected `going` players | Yes | **Yes (High)** | Organizer sees **"Copy / Share Unpaid List to WhatsApp"** |
| `session_cancelled` | Creator cancels session | All `going` & `waitlist` players | Yes | **Yes (High)** | Organizer sees **"Notify Group on WhatsApp"** |

---

## 2. One-Tap WhatsApp & Copy-Message Templates (`packages/shared/src/utils/whatsapp.ts`)

All WhatsApp links use the universal deep-link format:
- Group/general share: `https://wa.me/?text=${encodeURIComponent(message)}`
- Direct ping to creator (when creator phone is configured): `https://wa.me/${sanitizedPhone}?text=${encodeURIComponent(message)}`

Every WhatsApp button also provides a **Copy Text** icon fallback for desktop users or other chat apps (Telegram, Signal, SMS).

### 2.1 Session Invite Message (Organizer -> Friend Group)
```text
🏸 *Saturday Morning Smash*
📅 Sat, 20 Dec 2026 • 7:00 – 9:00 AM
📍 PlayArena Badminton — Court 3 & Court 4 (Wooden)
🗺️ Map: https://maps.google.com/?q=PlayArena+Badminton
👥 Slots: 6 / 10 confirmed (4 spots left; waitlist opens once full)
💰 Est. Fee: ₹200 / player

Confirm your spot here:
https://racketpal.app/invite/abc123xyz
```

### 2.2 Payment Confirmation Ping (Friend -> Group Creator)
Shown right after the friend submits **"I Paid"** in RacketPal:
```text
Hi Rahul! I've paid *₹150* for *Saturday Morning Smash* (20 Dec).
• Method: UPI
• Ref ID: 435289102345
• Proof uploaded on RacketPal

Please approve my payment here:
https://racketpal.app/sessions/sess-123#approvals
```

### 2.3 Payment Reminder Message (Organizer -> Group or Unpaid Friends)
```text
🏸 *Payment Reminder — Saturday Morning Smash (20 Dec)*

Pending payments:
• Karthik — ₹200
• Vikram — ₹250 (incl. +₹50 guest fee)

💳 Pay via UPI: `rahul@okaxis`
Once paid, tap "I Paid" here so I can confirm:
https://racketpal.app/invite/abc123xyz
```

---

## 3. Web Push Notifications Architecture

### 3.1 Generating VAPID Keys (One-Time Setup)
```bash
npx web-push generate-vapid-keys
```
Store the outputs in `apps/api/.env` (and the public key in `apps/web/.env`):
- `VAPID_PUBLIC_KEY` / `NUXT_PUBLIC_VAPID_PUBLIC_KEY` (safe to expose to clients)
- `VAPID_PRIVATE_KEY` (API server-only secret)
- `VAPID_SUBJECT` (e.g., `mailto:admin@racketpal.app`)

### 3.2 PWA Manifest (`public/manifest.webmanifest`)
Required so mobile browsers (especially **iOS Safari 16.4+**) allow Web Push notifications when installed via *Share -> Add to Home Screen*:
```json
{
  "name": "RacketPal",
  "short_name": "RacketPal",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#0f172a",
  "theme_color": "#10b981",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

### 3.3 Service Worker (`public/sw.js`)
Handles incoming push payloads and focuses/opens the exact RacketPal session page on click:
```js
self.addEventListener('push', (event) => {
  if (!event.data) return
  const payload = event.data.json()
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-72.png',
      tag: payload.tag || 'racketpal-general',
      data: { url: payload.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = event.notification.data?.url || '/'
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(targetUrl) && 'focus' in client) {
          return client.focus()
        }
      }
      return clients.openWindow(targetUrl)
    }),
  )
})
```

### 3.4 Unified Push Dispatcher & Stale Cleanup (`apps/api/src/utils/push.ts`)
- Called by `apps/api/src/services/notification.service.ts` **after** database transactions commit:
  1. **Web Push (`push_subscriptions`)**: Fetch all browser subscriptions for `userId` and send concurrently via `Promise.allSettled(subs.map(sub => webpush.sendNotification(...)))`. Automatically delete any row returning HTTP `404` or `410 Gone`.
  2. **Mobile Push Ready (`mobile_push_tokens`)**: When the mobile app registers device tokens via `POST /api/v1/push/mobile-token`, the same dispatcher fans out to Expo Push API / FCM / APNs using the exact same notification payload (`title`, `body`, `data.url`) and prunes invalid/unregistered tokens.
- Never let a push network error fail the core RSVP, `+ Add Court`, or Payment API response—log the error and return success once the DB transaction commits.

### 3.5 Permission Prompt UX & iOS Fallback
- Never prompt for Notification permission on first page load.
- Show a friendly opt-in banner after a meaningful action (e.g., joining a group, creating a session, or joining a waitlist): *"Get instant alerts when a waitlist spot opens or a friend confirms payment."*
- Detect iOS Safari in non-standalone mode (`isIOS && !isStandalone`) and display a 2-step tooltip: *"On iPhone, tap Share -> Add to Home Screen to enable push alerts."*
