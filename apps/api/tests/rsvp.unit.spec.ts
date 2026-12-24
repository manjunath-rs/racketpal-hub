import {
  addGuestParticipantSchema,
  addSessionCourtSchema,
  createSessionSchema,
  rsvpSchema,
} from '@racketpal/shared'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'

describe('Phase 3 schemas & route guards (unit)', () => {
  const app = createApp()

  it('validates createSessionSchema with attached courts[] and rejects invalid dates', () => {
    const valid = createSessionSchema.safeParse({
      title: 'Saturday Morning Smash',
      sessionDate: '2026-12-20',
      startTime: '07:00',
      endTime: '09:00',
      venue: 'PlayArena',
      maxPlayers: 6,
      pricingMode: 'equal_split',
      totalCourtCostMinor: 100000,
      shuttleCostMinor: 20000,
      courts: [
        {
          courtName: 'PlayArena',
          courtNumber: 'Court 3',
          surfaceType: 'wooden',
          courtCostMinor: 100000,
          addedPlayerSlots: 6,
        },
      ],
    })
    expect(valid.success).toBe(true)

    const invalidDate = createSessionSchema.safeParse({
      title: 'Bad Date',
      sessionDate: '20-12-2026',
      startTime: '07:00',
      endTime: '09:00',
      venue: 'PlayArena',
      maxPlayers: 4,
    })
    expect(invalidDate.success).toBe(false)

    const invalidTimeRange = createSessionSchema.safeParse({
      title: 'Bad Time Range',
      sessionDate: '2026-12-20',
      startTime: '09:00',
      endTime: '07:00',
      venue: 'PlayArena',
      maxPlayers: 4,
    })
    expect(invalidTimeRange.success).toBe(false)

    const largeCourtSession = createSessionSchema.safeParse({
      title: 'Club Tournament',
      sessionDate: '2026-12-20',
      startTime: '07:00',
      endTime: '10:00',
      venue: 'PlayArena',
      maxPlayers: 32,
      courts: [
        {
          courtName: 'PlayArena',
          surfaceType: 'wooden',
          courtCostMinor: 0,
          addedPlayerSlots: 32,
        },
      ],
    })
    expect(largeCourtSession.success).toBe(true)
  })

  it('validates addSessionCourtSchema defaults and rsvpSchema actions', () => {
    const parsedCourt = addSessionCourtSchema.parse({
      courtName: 'PlayArena',
      courtNumber: 'Court 4',
      courtCostMinor: 60000,
      addedPlayerSlots: 4,
    })
    expect(parsedCourt.expandMaxPlayers).toBe(true)
    expect(parsedCourt.saveToDirectory).toBe(false)
    expect(parsedCourt.surfaceType).toBe('synthetic')

    expect(rsvpSchema.safeParse({ action: 'going' }).success).toBe(true)
    expect(rsvpSchema.safeParse({ action: 'waitlist' }).success).toBe(false)
    expect(addGuestParticipantSchema.safeParse({ guestName: 'Deepak' }).success).toBe(true)
    expect(addGuestParticipantSchema.safeParse({ guestName: '' }).success).toBe(false)
  })

  it('requires authentication for POST /api/v1/sessions, POST /rsvp, and validates UUID params', async () => {
    const unauthCreate = await request(app).post('/api/v1/sessions').send({})
    expect(unauthCreate.status).toBe(401)
    expect(unauthCreate.body.error.code).toBe('UNAUTHORIZED')

    const badUuidRsvp = await request(app)
      .post('/api/v1/sessions/not-a-uuid/rsvp')
      .send({ action: 'going' })
    expect(badUuidRsvp.status).toBe(422)
    expect(badUuidRsvp.body.error.code).toBe('VALIDATION_ERROR')

    const unauthRsvp = await request(app)
      .post('/api/v1/sessions/11111111-1111-4111-8111-111111111111/rsvp')
      .send({ action: 'going' })
    expect(unauthRsvp.status).toBe(401)
    expect(unauthRsvp.body.error.code).toBe('UNAUTHORIZED')
  })
})
