import { and, eq } from 'drizzle-orm'
import { env } from '../config/env.js'
import {
  courts,
  db,
  groupMembers,
  groups,
  pool,
  sessionCourts,
  sessionParticipants,
  sessions,
  users,
} from './index.js'
import { recalculateSessionPricingTx } from '../services/pricing.service.js'
import { hashPassword } from '../utils/password.js'

const DEMO_PASSWORD = 'Password123!'
const DEMO_GROUP_INVITE_CODE = 'weekend-smashers-demo'
const DEMO_SESSION_INVITE_TOKEN = 'saturday-smash-demo'

const SEED_USERS = [
  {
    key: 'rahul',
    name: 'Rahul Sharma',
    email: 'rahul@racketpal.test',
    phone: '+91 98765 43210',
    defaultPaymentUpi: 'rahul@okaxis',
    defaultPaymentNote: 'Pay via GPay/PhonePe and attach screenshot in RacketPal.',
    role: 'admin' as const,
    userRole: 'admin' as const,
  },
  {
    key: 'priya',
    name: 'Priya Nair',
    email: 'priya@racketpal.test',
    phone: '+91 98765 11111',
    defaultPaymentUpi: null,
    defaultPaymentNote: null,
    role: 'member' as const,
    userRole: 'player' as const,
  },
  {
    key: 'arjun',
    name: 'Arjun Menon',
    email: 'arjun@racketpal.test',
    phone: '+91 98765 22222',
    defaultPaymentUpi: null,
    defaultPaymentNote: null,
    role: 'member' as const,
    userRole: 'player' as const,
  },
  {
    key: 'karthik',
    name: 'Karthik Rao',
    email: 'karthik@racketpal.test',
    phone: '+91 98765 33333',
    defaultPaymentUpi: null,
    defaultPaymentNote: null,
    role: 'member' as const,
    userRole: 'player' as const,
  },
  {
    key: 'deepak',
    name: 'Deepak Verma',
    email: 'deepak@racketpal.test',
    phone: '+91 98765 44444',
    defaultPaymentUpi: null,
    defaultPaymentNote: null,
    role: 'member' as const,
    userRole: 'player' as const,
  },
] as const

function getNextSaturdayIso(): string {
  const now = new Date()
  const day = now.getDay() // 0 Sun .. 6 Sat
  const daysUntilSat = (6 - day + 7) % 7 || 7
  const nextSat = new Date(now.getTime() + daysUntilSat * 24 * 60 * 60 * 1000)
  return nextSat.toISOString().slice(0, 10)
}

async function seed() {
  if (env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    console.error('Refusing to seed in production without --force flag.')
    process.exit(1)
  }

  console.log('Seeding RacketPal test users & sample data...')
  const passwordHash = await hashPassword(DEMO_PASSWORD)

  // 1. Upsert test users
  const userIds = new Map<string, string>()
  for (const u of SEED_USERS) {
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, u.email))
      .limit(1)

    if (existing) {
      if (u.userRole === 'admin') {
        await db.update(users).set({ role: 'admin' }).where(eq(users.id, existing.id))
      }
      userIds.set(u.key, existing.id)
    } else {
      const [created] = await db
        .insert(users)
        .values({
          name: u.name,
          email: u.email,
          phone: u.phone,
          role: u.userRole,
          passwordHash,
          defaultPaymentUpi: u.defaultPaymentUpi,
          defaultPaymentNote: u.defaultPaymentNote,
          isGuest: false,
        })
        .returning({ id: users.id })
      userIds.set(u.key, created!.id)
    }
  }

  const rahulId = userIds.get('rahul')!

  // 2. Upsert demo group ("Weekend Smashers")
  let [group] = await db
    .select()
    .from(groups)
    .where(eq(groups.inviteCode, DEMO_GROUP_INVITE_CODE))
    .limit(1)

  if (!group) {
    const [created] = await db
      .insert(groups)
      .values({
        name: 'Weekend Smashers',
        description: 'Saturday morning badminton squad — doubles & mixed rotation.',
        creatorId: rahulId,
        defaultVenue: 'PlayArena Badminton',
        defaultMaxPlayers: 4,
        defaultCurrency: 'INR',
        defaultPaymentUpi: 'rahul@okaxis',
        defaultPaymentInstructions: 'Pay via UPI and click "I Paid" in RacketPal.',
        inviteCode: DEMO_GROUP_INVITE_CODE,
      })
      .returning()
    group = created!
  }

  // 3. Ensure all 5 users are in group_members
  for (const u of SEED_USERS) {
    const uid = userIds.get(u.key)!
    const [existingMember] = await db
      .select({ id: groupMembers.id })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, group.id), eq(groupMembers.userId, uid)))
      .limit(1)

    if (!existingMember) {
      await db.insert(groupMembers).values({
        groupId: group.id,
        userId: uid,
        role: u.role,
      })
    }
  }

  // 4. Upsert 2 saved courts for the group
  const seedCourts = [
    {
      name: 'PlayArena Badminton',
      address: 'Sarjapur Road, Bengaluru',
      mapsUrl: 'https://maps.google.com/?q=PlayArena+Badminton',
      defaultCourtNumber: 'Court 3',
      surfaceType: 'wooden' as const,
      hourlyRateMinor: 50000,
      defaultPlayersPerCourt: 4,
      notes: 'Non-marking gum-sole shoes mandatory.',
    },
    {
      name: 'SmashHub Indoor Arena',
      address: 'HSR Layout Sector 2, Bengaluru',
      mapsUrl: 'https://maps.google.com/?q=SmashHub+Badminton',
      defaultCourtNumber: 'Court 1',
      surfaceType: 'synthetic' as const,
      hourlyRateMinor: 45000,
      defaultPlayersPerCourt: 4,
      notes: 'Parking available behind Gate 2.',
    },
  ]

  let playArenaCourtId: string | null = null
  for (const c of seedCourts) {
    const [existingCourt] = await db
      .select({ id: courts.id })
      .from(courts)
      .where(and(eq(courts.groupId, group.id), eq(courts.name, c.name)))
      .limit(1)

    if (existingCourt) {
      if (c.name === 'PlayArena Badminton') playArenaCourtId = existingCourt.id
    } else {
      const [createdCourt] = await db
        .insert(courts)
        .values({
          groupId: group.id,
          createdBy: rahulId,
          ...c,
          currency: 'INR',
        })
        .returning({ id: courts.id })
      if (c.name === 'PlayArena Badminton') playArenaCourtId = createdCourt!.id
    }
  }

  if (playArenaCourtId && !group.defaultCourtId) {
    await db
      .update(groups)
      .set({ defaultCourtId: playArenaCourtId })
      .where(eq(groups.id, group.id))
  }

  // 5. Upsert active demo session (4/4 Going + 1 Waitlisted)
  let [demoSession] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.inviteToken, DEMO_SESSION_INVITE_TOKEN))
    .limit(1)

  if (!demoSession) {
    const [createdSession] = await db
      .insert(sessions)
      .values({
        groupId: group.id,
        creatorId: rahulId,
        title: 'Saturday Morning Smash',
        sessionDate: getNextSaturdayIso(),
        startTime: '07:00',
        endTime: '09:00',
        timezone: 'Asia/Kolkata',
        venue: 'PlayArena Badminton',
        courtDetails: 'Court 3',
        notes: 'Bring non-marking shoes and water. Extra court opens if waitlist hits 3+!',
        maxPlayers: 4,
        inviteToken: DEMO_SESSION_INVITE_TOKEN,
        pricingMode: 'equal_split',
        baseFeeMinor: 0,
        totalCourtCostMinor: 100000, // ₹1,000 for 2 hrs
        shuttleCostMinor: 20000, // ₹200 shuttles
        currency: 'INR',
        paymentUpi: 'rahul@okaxis',
        paymentInstructions: 'Pay via GPay/PhonePe and upload screenshot in RacketPal.',
        status: 'full',
      })
      .returning()
    demoSession = createdSession!

    await db.insert(sessionCourts).values({
      sessionId: demoSession.id,
      courtId: playArenaCourtId,
      courtName: 'PlayArena Badminton',
      courtNumber: 'Court 3',
      surfaceType: 'wooden',
      address: 'Sarjapur Road, Bengaluru',
      mapsUrl: 'https://maps.google.com/?q=PlayArena+Badminton',
      startTime: '07:00',
      endTime: '09:00',
      courtCostMinor: 100000,
      addedPlayerSlots: 4,
    })

    await db.insert(sessionParticipants).values([
      {
        sessionId: demoSession.id,
        userId: userIds.get('rahul')!,
        rsvpStatus: 'going',
        paymentStatus: 'waived',
      },
      {
        sessionId: demoSession.id,
        userId: userIds.get('priya')!,
        rsvpStatus: 'going',
        paymentStatus: 'paid',
      },
      {
        sessionId: demoSession.id,
        userId: userIds.get('arjun')!,
        rsvpStatus: 'going',
        paymentStatus: 'unpaid',
      },
      {
        sessionId: demoSession.id,
        userId: userIds.get('karthik')!,
        rsvpStatus: 'going',
        adjustmentMinor: -5000,
        adjustmentReason: 'Brought 1 tube of feather shuttlecocks (-₹50)',
        paymentStatus: 'unpaid',
      },
      {
        sessionId: demoSession.id,
        userId: userIds.get('deepak')!,
        rsvpStatus: 'waitlist',
        waitlistPosition: 1,
        paymentStatus: 'unpaid',
      },
    ])

    await recalculateSessionPricingTx(db, demoSession.id)
  }

  console.log('\n✅ RacketPal demo seed complete!\n')
  console.log('Test Accounts (Password for all: Password123!):')
  for (const u of SEED_USERS) {
    console.log(`  • ${u.name.padEnd(15)} | ${u.email.padEnd(26)} | ${u.userRole}`)
  }
  console.log(`\nDemo Session Invite: ${env.APP_WEB_URL}/invite/${DEMO_SESSION_INVITE_TOKEN}\n`)
}

seed()
  .catch((err) => {
    console.error('❌ Seed failed:', err)
    process.exitCode = 1
  })
  .finally(async () => {
    await pool.end()
  })
