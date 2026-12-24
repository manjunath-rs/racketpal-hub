import { eq, inArray } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { checkDbConnection, db, sessions, users } from '../src/db/index.js'

const dbStatus = await checkDbConnection()
const describeIfDb = dbStatus === 'up' ? describe : describe.skip

describeIfDb('Phase 3 Integration — Members-Only RSVP, Concurrency, FIFO Waitlist, + Add Guest & + Add Court', () => {
  const app = createApp()
  const ts = Date.now()
  const hostEmail = `p3-host-${ts}@example.com`
  const playerEmails = [1, 2, 3, 4, 5].map((n) => `p3-player-${n}-${ts}@example.com`)

  let hostToken = ''
  let sessionId = ''
  let inviteToken = ''
  let court2Id = ''

  afterAll(async () => {
    if (sessionId) {
      await db.delete(sessions).where(eq(sessions.id, sessionId)).catch(() => undefined)
    }
    await db
      .delete(users)
      .where(inArray(users.email, [hostEmail, ...playerEmails]))
      .catch(() => undefined)
  })

  it('requires sign-in to RSVP, supports admin + Add Guest, handles 5 parallel member Going RSVPs without overbooking, promotes FIFO on dropout, expands via + Add Court, and enforces COURT_SLOTS_IN_USE', async () => {
    // 1. Register host and promote to club admin
    const regHost = await request(app).post('/api/v1/auth/register').send({
      name: 'Host Rahul',
      email: hostEmail,
      password: 'Password123!',
    })
    expect(regHost.status).toBe(201)
    await db
      .update(users)
      .set({ role: 'admin' })
      .where(eq(users.id, regHost.body.user.id))
    hostToken = regHost.body.accessToken

    // Register 5 club member accounts
    const players: Array<{ id: string; token: string; email: string }> = []
    for (let i = 0; i < playerEmails.length; i++) {
      const email = playerEmails[i]!
      const reg = await request(app).post('/api/v1/auth/register').send({
        name: `Player ${i + 1}`,
        email,
        password: 'Password123!',
      })
      expect(reg.status).toBe(201)
      players.push({
        id: reg.body.user.id as string,
        token: reg.body.accessToken as string,
        email,
      })
    }

    // 2. Create session with maxPlayers = 2, creatorIsPlaying = false (so 2 open slots)
    const createRes = await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        title: 'Concurrency Smash',
        sessionDate: '2026-12-26',
        startTime: '07:00',
        endTime: '09:00',
        venue: 'PlayArena',
        maxPlayers: 2,
        pricingMode: 'equal_split',
        totalCourtCostMinor: 60000,
        shuttleCostMinor: 0,
        creatorIsPlaying: false,
        courts: [
          {
            courtName: 'PlayArena',
            courtNumber: 'Court 1',
            surfaceType: 'wooden',
            courtCostMinor: 60000,
            addedPlayerSlots: 2,
          },
        ],
      })
    expect(createRes.status).toBe(201)
    sessionId = createRes.body.session.id
    inviteToken = createRes.body.session.inviteToken

    // Public invite endpoint works without auth
    const pubInvite = await request(app).get(`/api/v1/invites/${inviteToken}`)
    expect(pubInvite.status).toBe(200)
    expect(pubInvite.body.courts).toHaveLength(1)

    // 2b. Unauthenticated RSVP is blocked (Members-Only RSVP)
    const unauthRsvp = await request(app)
      .post(`/api/v1/sessions/${sessionId}/rsvp`)
      .send({ action: 'going' })
    expect(unauthRsvp.status).toBe(401)
    expect(unauthRsvp.body.error.code).toBe('UNAUTHORIZED')

    // 2c. Regular player cannot manually add a guest (Admin only)
    const playerAddGuest = await request(app)
      .post(`/api/v1/sessions/${sessionId}/guests`)
      .set('Authorization', `Bearer ${players[0]!.token}`)
      .send({ guestName: 'Unauthorized Guest' })
    expect(playerAddGuest.status).toBe(403)
    expect(playerAddGuest.body.error.code).toBe('FORBIDDEN')

    // 3. Fire 5 concurrent authenticated member Going RSVPs via Promise.all
    const parallelResponses = await Promise.all(
      players.map(async (p) => {
        const res = await request(app)
          .post(`/api/v1/sessions/${sessionId}/rsvp`)
          .set('Authorization', `Bearer ${p.token}`)
          .send({ action: 'going' })
        return { player: p, res }
      }),
    )

    for (const { res } of parallelResponses) {
      expect(res.status).toBe(200)
    }

    // Anonymous caller on GET /sessions/:id does not see creator phone or payment UPI
    const anonDetail = await request(app).get(`/api/v1/sessions/${sessionId}`)
    expect(anonDetail.status).toBe(200)
    expect(anonDetail.body.creator.phone).toBeNull()
    expect(anonDetail.body.session.paymentUpi).toBeNull()

    const goingEntries = parallelResponses.filter((e) => e.res.body.participant.rsvpStatus === 'going')
    const waitlistEntries = parallelResponses.filter(
      (e) => e.res.body.participant.rsvpStatus === 'waitlist',
    )

    // Strict FOR UPDATE invariant: exactly 2 going, 3 waitlist with contiguous 1,2,3
    expect(goingEntries).toHaveLength(2)
    expect(waitlistEntries).toHaveLength(3)
    const positions = waitlistEntries
      .map((e) => e.res.body.participant.waitlistPosition)
      .sort()
    expect(positions).toEqual([1, 2, 3])

    // 4. First confirmed member cancels -> Waitlist #1 auto-promotes
    const dropper = goingEntries[0]!.player
    const wl1 = waitlistEntries.find((e) => e.res.body.participant.waitlistPosition === 1)!

    const dropRes = await request(app)
      .post(`/api/v1/sessions/${sessionId}/rsvp`)
      .set('Authorization', `Bearer ${dropper.token}`)
      .send({ action: 'declined' })
    expect(dropRes.status).toBe(200)
    expect(dropRes.body.promotedParticipantId).toBe(wl1.res.body.participant.id)

    // 5. Organizer clicks "+ Add Court" (+4 slots, +₹600) -> remaining 2 waitlisted auto-promote!
    const addCourtRes = await request(app)
      .post(`/api/v1/sessions/${sessionId}/courts`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        courtName: 'PlayArena',
        courtNumber: 'Court 2',
        surfaceType: 'wooden',
        courtCostMinor: 60000,
        addedPlayerSlots: 4,
        expandMaxPlayers: true,
        saveToDirectory: false,
      })
    expect(addCourtRes.status).toBe(201)
    court2Id = addCourtRes.body.sessionCourt.id
    expect(addCourtRes.body.sessionSummary.maxPlayers).toBe(6)
    expect(addCourtRes.body.sessionSummary.goingCount).toBe(4)
    expect(addCourtRes.body.sessionSummary.waitlistCount).toBe(0)
    expect(addCourtRes.body.sessionSummary.totalCourtCostMinor).toBe(120000)
    expect(addCourtRes.body.promotedParticipants).toHaveLength(2)

    // 5b. Admin manually adds a one-off "+1 Guest" (takes slot 5 of 6)
    const addGuestRes = await request(app)
      .post(`/api/v1/sessions/${sessionId}/guests`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ guestName: 'Walk-in Guest', guestPhone: '+91 98765 00001' })
    expect(addGuestRes.status).toBe(201)
    expect(addGuestRes.body.participant.userId).toBeNull()
    expect(addGuestRes.body.participant.guestName).toBe('Walk-in Guest')
    expect(addGuestRes.body.participant.rsvpStatus).toBe('going')
    expect(addGuestRes.body.sessionSummary.goingCount).toBe(5)

    // 6. Attempt to remove Court 2 with reduceMaxPlayers=true -> 6-4 = 2 < 5 going -> 409 COURT_SLOTS_IN_USE
    const removeFail = await request(app)
      .delete(`/api/v1/sessions/${sessionId}/courts/${court2Id}?reduceMaxPlayers=true`)
      .set('Authorization', `Bearer ${hostToken}`)
    expect(removeFail.status).toBe(409)
    expect(removeFail.body.error.code).toBe('COURT_SLOTS_IN_USE')

    // 6b. Attempt to shrink maxPlayers below current going count via PATCH -> 409 COURT_SLOTS_IN_USE
    const shrinkFail = await request(app)
      .patch(`/api/v1/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ maxPlayers: 2 })
    expect(shrinkFail.status).toBe(409)
    expect(shrinkFail.body.error.code).toBe('COURT_SLOTS_IN_USE')

    // 7. Organizer can toggle a participant between Paid and Pending
    const targetParticipantId = wl1.res.body.participant.id as string
    const markPaidRes = await request(app)
      .patch(`/api/v1/sessions/${sessionId}/participants/${targetParticipantId}/payment-status`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ paymentStatus: 'paid' })
    expect(markPaidRes.status).toBe(200)
    expect(markPaidRes.body.participant.paymentStatus).toBe('paid')

    const markPendingRes = await request(app)
      .patch(`/api/v1/sessions/${sessionId}/participants/${targetParticipantId}/payment-status`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ paymentStatus: 'pending' })
    expect(markPendingRes.status).toBe(200)
    expect(markPendingRes.body.participant.paymentStatus).toBe('unpaid')

    // 8. Member's session list reflects their RSVP status (myRsvpStatus)
    const playerSessions = await request(app)
      .get('/api/v1/sessions')
      .set('Authorization', `Bearer ${wl1.player.token}`)
    expect(playerSessions.status).toBe(200)
    const matchedSession = playerSessions.body.sessions.find(
      (s: { id: string }) => s.id === sessionId,
    )
    expect(matchedSession).toBeTruthy()
    expect(matchedSession.myRsvpStatus).toBe('going')
    expect(matchedSession.myWaitlistPosition).toBeNull()

    // 9. Cancel session -> further court additions and guest additions are blocked with 409 SESSION_LOCKED
    const cancelRes = await request(app)
      .patch(`/api/v1/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ status: 'cancelled' })
    expect(cancelRes.status).toBe(200)

    const addCourtAfterCancel = await request(app)
      .post(`/api/v1/sessions/${sessionId}/courts`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        courtName: 'PlayArena',
        courtNumber: 'Court 3',
        surfaceType: 'wooden',
        courtCostMinor: 60000,
        addedPlayerSlots: 4,
      })
    expect(addCourtAfterCancel.status).toBe(409)
    expect(addCourtAfterCancel.body.error.code).toBe('SESSION_LOCKED')

    const addGuestAfterCancel = await request(app)
      .post(`/api/v1/sessions/${sessionId}/guests`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ guestName: 'Late Guest' })
    expect(addGuestAfterCancel.status).toBe(409)
    expect(addGuestAfterCancel.body.error.code).toBe('SESSION_LOCKED')
  })
})
