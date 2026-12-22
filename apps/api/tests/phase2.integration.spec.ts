import { eq } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { checkDbConnection, db, groups, users } from '../src/db/index.js'

const dbStatus = await checkDbConnection()
const describeIfDb = dbStatus === 'up' ? describe : describe.skip

describeIfDb('Phase 2 Integration (PostgreSQL + Express 5)', () => {
  const app = createApp()
  const uniqueSuffix = Date.now()
  const adminEmail = `phase2-admin-${uniqueSuffix}@example.com`
  const memberEmail = `phase2-member-${uniqueSuffix}@example.com`

  let adminAccessToken = ''
  let adminRefreshToken = ''
  let memberAccessToken = ''
  let createdGroupId = ''
  let groupInviteCode = ''
  let createdCourtId = ''

  beforeAll(async () => {
    // Ensure schema is reachable
    expect(await checkDbConnection()).toBe('up')
  })

  afterAll(async () => {
    if (createdGroupId) {
      await db.delete(groups).where(eq(groups.id, createdGroupId)).catch(() => undefined)
    }
    await db.delete(users).where(eq(users.email, adminEmail)).catch(() => undefined)
    await db.delete(users).where(eq(users.email, memberEmail)).catch(() => undefined)
  })

  it('registers admin & member, supports dual Bearer/Cookie auth, and rotates refresh tokens with reuse detection', async () => {
    const regAdmin = await request(app).post('/api/v1/auth/register').send({
      name: 'Rahul Admin',
      email: adminEmail,
      password: 'Password123!',
    })
    expect(regAdmin.status).toBe(201)
    expect(regAdmin.headers['set-cookie']).toBeTruthy()
    adminAccessToken = regAdmin.body.accessToken
    adminRefreshToken = regAdmin.body.refreshToken

    // Update organizer payment profile via Bearer token
    const updateMe = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        defaultPaymentUpi: 'rahul@okaxis',
        address: '42 Sarjapur Road, Bengaluru',
      })
    expect(updateMe.status).toBe(200)
    expect(updateMe.body.user.defaultPaymentUpi).toBe('rahul@okaxis')
    expect(updateMe.body.user.address).toBe('42 Sarjapur Road, Bengaluru')

    // Rotate refresh token
    const oldRefresh = adminRefreshToken
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefresh })
    expect(refreshRes.status).toBe(200)
    adminAccessToken = refreshRes.body.accessToken
    adminRefreshToken = refreshRes.body.refreshToken
    expect(adminRefreshToken).not.toBe(oldRefresh)

    // Replay old revoked refresh token -> 401 and revokes rotated token too
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefresh })
    expect(replayRes.status).toBe(401)

    // Assert mass revocation persisted (rotated token is now also invalid!)
    const revokedAfterReplay = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: adminRefreshToken })
    expect(revokedAfterReplay.status).toBe(401)

    // Re-login cleanly to continue tests
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: adminEmail,
      password: 'Password123!',
    })
    expect(loginRes.status).toBe(200)
    expect(loginRes.body.user.hasPassword).toBe(true)
    adminAccessToken = loginRes.body.accessToken
    const preChangeRefresh = loginRes.body.refreshToken as string

    // Wrong current password -> 400 INVALID_CURRENT_PASSWORD
    const wrongCurrentRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        currentPassword: 'WrongPassword!',
        newPassword: 'UpdatedPassword123!',
        confirmPassword: 'UpdatedPassword123!',
      })
    expect(wrongCurrentRes.status).toBe(400)
    expect(wrongCurrentRes.body.error.code).toBe('INVALID_CURRENT_PASSWORD')

    // Valid password change -> 200, revokes prior refresh token, and accepts new password
    const changePwRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        currentPassword: 'Password123!',
        newPassword: 'UpdatedPassword123!',
        confirmPassword: 'UpdatedPassword123!',
      })
    expect(changePwRes.status).toBe(200)
    expect(changePwRes.body.ok).toBe(true)
    adminAccessToken = changePwRes.body.accessToken

    // Prior refresh token is now revoked
    const oldRefreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: preChangeRefresh })
    expect(oldRefreshRes.status).toBe(401)

    // Old password rejected, new password accepted
    const oldPwLogin = await request(app).post('/api/v1/auth/login').send({
      email: adminEmail,
      password: 'Password123!',
    })
    expect(oldPwLogin.status).toBe(401)

    const newPwLogin = await request(app).post('/api/v1/auth/login').send({
      email: adminEmail,
      password: 'UpdatedPassword123!',
    })
    expect(newPwLogin.status).toBe(200)
    adminAccessToken = newPwLogin.body.accessToken

    // Register second user (member)
    const regMember = await request(app).post('/api/v1/auth/register').send({
      name: 'Priya Player',
      email: memberEmail,
      password: 'Password123!',
    })
    expect(regMember.status).toBe(201)
    memberAccessToken = regMember.body.accessToken
  })

  it('creates group, joins via invite code, enforces admin RBAC, and manages saved courts', async () => {
    const createGroupRes = await request(app)
      .post('/api/v1/groups')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        name: 'Weekend Smashers',
        defaultMaxPlayers: 6,
        defaultPaymentUpi: 'rahul@okaxis',
      })
    expect(createGroupRes.status).toBe(201)
    createdGroupId = createGroupRes.body.group.id
    groupInviteCode = createGroupRes.body.group.inviteCode

    // Member joins via invite code
    const joinRes = await request(app)
      .post(`/api/v1/groups/join/${groupInviteCode}`)
      .set('Authorization', `Bearer ${memberAccessToken}`)
    expect(joinRes.status).toBe(200)
    expect(joinRes.body.group.id).toBe(createdGroupId)

    // Regular member cannot edit group settings -> 403
    const forbiddenEdit = await request(app)
      .patch(`/api/v1/groups/${createdGroupId}`)
      .set('Authorization', `Bearer ${memberAccessToken}`)
      .send({ name: 'Hacked Group' })
    expect(forbiddenEdit.status).toBe(403)

    // Admin adds a saved court to the group
    const createCourtRes = await request(app)
      .post('/api/v1/courts')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        groupId: createdGroupId,
        name: 'PlayArena Badminton',
        defaultCourtNumber: 'Court 3',
        surfaceType: 'wooden',
        hourlyRateMinor: 50000,
        defaultPlayersPerCourt: 6,
      })
    expect(createCourtRes.status).toBe(201)
    createdCourtId = createCourtRes.body.court.id

    // Member can view group's saved courts
    const listCourts = await request(app)
      .get(`/api/v1/courts?groupId=${createdGroupId}&surfaceType=wooden`)
      .set('Authorization', `Bearer ${memberAccessToken}`)
    expect(listCourts.status).toBe(200)
    expect(listCourts.body.courts).toHaveLength(1)

    // Member cannot archive group court -> 403
    const forbiddenArchive = await request(app)
      .delete(`/api/v1/courts/${createdCourtId}`)
      .set('Authorization', `Bearer ${memberAccessToken}`)
    expect(forbiddenArchive.status).toBe(403)

    // Admin soft-archives court -> 200
    const archiveRes = await request(app)
      .delete(`/api/v1/courts/${createdCourtId}`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
    expect(archiveRes.status).toBe(200)
    expect(archiveRes.body.court.isArchived).toBe(true)
  })
})
