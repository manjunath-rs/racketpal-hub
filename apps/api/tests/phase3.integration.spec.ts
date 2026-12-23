import { eq } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { checkDbConnection, db, sessions, users } from '../src/db/index.js'

const dbStatus = await checkDbConnection()
const describeIfDb = dbStatus === 'up' ? describe : describe.skip

describeIfDb('Phase 3 Integration — Concurrency, FIFO Waitlist & + Add Court', () => {
  const app = createApp()
  const ts = Date.now()
  const hostEmail = `p3-host-${ts}@example.com`
  const guestClaimEmail = `p3-guestclaim-${ts}@example.com`

  let hostToken = ''
  let sessionId = ''
  let inviteToken = ''
  let court2Id = ''
  let guestTokenToClaim = ''

  afterAll(async () => {
    if (sessionId) {
      await db.delete(sessions).where(eq(sessions.id, sessionId)).catch(() => undefined)
    }
    await db.delete(users).where(eq(users.email, hostEmail)).catch(() => undefined)
    await db.delete(users).where(eq(users.email, guestClaimEmail)).catch(() => undefined)
  })

  it('handles 5 parallel Going RSVPs on a 2-slot session without overbooking, promotes FIFO on dropout, expands via + Add Court, and enforces COURT_SLOTS_IN_USE', async () => {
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

    // 3. Fire 5 concurrent guest Going RSVPs via Promise.all
    const parallelResponses = await Promise.all(
      ['Player1', 'Player2', 'Player3', 'Player4', 'Player5'].map((name) =>
        request(app)
          .post(`/api/v1/sessions/${sessionId}/rsvp`)
          .send({ action: 'going', guestName: name }),
      ),
    )

    for (const r of parallelResponses) {
      expect(r.status).toBe(200)
      expect(r.body.guestToken).toBeTruthy()
      expect(r.headers['set-cookie']?.some((c: string) => c.startsWith(`rp_guest_${sessionId}=`))).toBe(
        true,
      )
    }

    // Anonymous caller on GET /sessions/:id does not see creator phone or payment UPI
    const anonDetail = await request(app).get(`/api/v1/sessions/${sessionId}`)
    expect(anonDetail.status).toBe(200)
    expect(anonDetail.body.creator.phone).toBeNull()
    expect(anonDetail.body.session.paymentUpi).toBeNull()

    const goingRes = parallelResponses.filter((r) => r.body.participant.rsvpStatus === 'going')
    const waitlistRes = parallelResponses.filter(
      (r) => r.body.participant.rsvpStatus === 'waitlist',
    )

    // Strict FOR UPDATE invariant: exactly 2 going, 3 waitlist with contiguous 1,2,3
    expect(goingRes).toHaveLength(2)
    expect(waitlistRes).toHaveLength(3)
    const positions = waitlistRes.map((r) => r.body.participant.waitlistPosition).sort()
    expect(positions).toEqual([1, 2, 3])

    // 4. First confirmed player cancels -> Waitlist #1 auto-promotes
    const dropperToken = goingRes[0]!.body.guestToken as string
    const wl1 = waitlistRes.find((r) => r.body.participant.waitlistPosition === 1)!
    guestTokenToClaim = wl1.body.guestToken as string

    const dropRes = await request(app)
      .post(`/api/v1/sessions/${sessionId}/rsvp`)
      .set('X-Guest-Token', dropperToken)
      .send({ action: 'declined' })
    expect(dropRes.status).toBe(200)
    expect(dropRes.body.promotedParticipantId).toBe(wl1.body.participant.id)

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

    // 6. Attempt to remove Court 2 with reduceMaxPlayers=true -> 6-4 = 2 < 4 going -> 409 COURT_SLOTS_IN_USE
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
    const targetParticipantId = wl1.body.participant.id as string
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

    // 8. Guest creates an account and claims their guest participation
    const regGuest = await request(app).post('/api/v1/auth/register').send({
      name: 'Claimed Guest',
      email: guestClaimEmail,
      password: 'Password123!',
    })
    expect(regGuest.status).toBe(201)
    const claimRes = await request(app)
      .post('/api/v1/auth/claim-guest')
      .set('Authorization', `Bearer ${regGuest.body.accessToken}`)
      .send({ guestTokens: [guestTokenToClaim] })
    expect(claimRes.status).toBe(200)
    expect(claimRes.body.claimedCount).toBe(1)

    // 8b. Player's session list reflects their RSVP status (myRsvpStatus)
    const playerSessions = await request(app)
      .get('/api/v1/sessions')
      .set('Authorization', `Bearer ${regGuest.body.accessToken}`)
    expect(playerSessions.status).toBe(200)
    const matchedSession = playerSessions.body.sessions.find(
      (s: { id: string }) => s.id === sessionId,
    )
    expect(matchedSession).toBeTruthy()
    expect(matchedSession.myRsvpStatus).toBe('going')
    expect(matchedSession.myWaitlistPosition).toBeNull()

    // 9. Cancel session -> further court additions are blocked with 409 SESSION_LOCKED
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
  })
})
