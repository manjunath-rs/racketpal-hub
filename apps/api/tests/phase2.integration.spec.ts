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
    expect(regAdmin.body.user.role).toBe('player')
    expect(regAdmin.headers['set-cookie']).toBeTruthy()
    adminAccessToken = regAdmin.body.accessToken
    adminRefreshToken = regAdmin.body.refreshToken

    // New registration defaults to 'player' -> blocked from admin-only endpoints
    const playerUsersBlocked = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${adminAccessToken}`)
    expect(playerUsersBlocked.status).toBe(403)

    const playerCourtCreateBlocked = await request(app)
      .post('/api/v1/courts')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({ name: 'Unauthorized Court', surfaceType: 'wooden' })
    expect(playerCourtCreateBlocked.status).toBe(403)

    const playerSessionCreateBlocked = await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        title: 'Blocked Match',
        sessionDate: '2026-12-26',
        startTime: '07:00',
        endTime: '09:00',
        venue: 'PlayArena',
        maxPlayers: 4,
      })
    expect(playerSessionCreateBlocked.status).toBe(403)

    // Promote test admin user to global 'admin' role in DB
    await db
      .update(users)
      .set({ role: 'admin' })
      .where(eq(users.id, regAdmin.body.user.id))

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

    // Register second user (member/player)
    const regMember = await request(app).post('/api/v1/auth/register').send({
      name: 'Priya Player',
      email: memberEmail,
      password: 'Password123!',
    })
    expect(regMember.status).toBe(201)
    expect(regMember.body.user.role).toBe('player')
    memberAccessToken = regMember.body.accessToken

    // Admin can list users, cannot create a second admin via PATCH, and can atomically transfer Admin role
    const adminUsersList = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${adminAccessToken}`)
    expect(adminUsersList.status).toBe(200)

    const patchRoleIgnored = await request(app)
      .patch(`/api/v1/users/${regMember.body.user.id}`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({ role: 'admin', playerLevel: 'intermediate' })
    expect(patchRoleIgnored.status).toBe(200)
    expect(patchRoleIgnored.body.user.role).toBe('player')

    // Transfer Admin from admin -> member (atomically demotes previous admin to player)
    const transferRes = await request(app)
      .post(`/api/v1/users/${regMember.body.user.id}/transfer-admin`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
    expect(transferRes.status).toBe(200)
    expect(transferRes.body.newAdmin.role).toBe('admin')

    // Previous admin immediately loses admin access -> 403
    const prevAdminBlocked = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${adminAccessToken}`)
    expect(prevAdminBlocked.status).toBe(403)

    // New admin (member) can access /users and transfer Admin back cleanly
    const transferBackRes = await request(app)
      .post(`/api/v1/users/${regAdmin.body.user.id}/transfer-admin`)
      .set('Authorization', `Bearer ${memberAccessToken}`)
    expect(transferBackRes.status).toBe(200)
    expect(transferBackRes.body.newAdmin.role).toBe('admin')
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

    // Player can view shared club courts (read-only: canManage = false)
    const listCourts = await request(app)
      .get(`/api/v1/courts?groupId=${createdGroupId}&surfaceType=wooden`)
      .set('Authorization', `Bearer ${memberAccessToken}`)
    expect(listCourts.status).toBe(200)
    expect(listCourts.body.courts).toHaveLength(1)
    expect(listCourts.body.courts[0].canManage).toBe(false)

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
