import { z } from 'zod'
import {
  COURT_SURFACES,
  GROUP_ROLES,
  PAYMENT_METHODS,
  PLAYER_LEVELS,
  PRICING_MODES,
  PUSH_PLATFORMS,
  RSVP_ACTIONS,
  SESSION_STATUSES,
} from '../types/enums.js'

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/
const time24Regex = /^([01]\d|2[0-3]):[0-5]\d$/
const currencyRegex = /^[A-Z]{3}$/

// --- Auth Schemas ---
export const registerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(30).optional(),
})

export const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
})

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  avatarUrl: z.string().trim().max(300_000).nullable().optional(),
  playerLevel: z.enum(PLAYER_LEVELS).nullable().optional(),
  defaultPaymentUpi: z.string().trim().max(120).nullable().optional(),
  defaultPaymentNote: z.string().trim().max(500).nullable().optional(),
})

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1).optional(),
})

export const claimGuestSchema = z.object({
  guestTokens: z.array(z.string().min(8).max(128)).min(1).max(50),
})

// --- Group Schemas ---
export const createGroupSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).optional(),
  defaultCourtId: z.string().uuid().nullable().optional(),
  defaultVenue: z.string().trim().max(255).optional(),
  defaultMaxPlayers: z.number().int().min(2).max(64).default(4),
  defaultCurrency: z.string().regex(currencyRegex).default('INR'),
  defaultPaymentUpi: z.string().trim().max(120).optional(),
  defaultPaymentInstructions: z.string().trim().max(1000).optional(),
})

export const updateGroupSchema = createGroupSchema.partial()

export const updateGroupMemberSchema = z.object({
  role: z.enum(GROUP_ROLES).optional(),
  nickname: z.string().trim().max(80).nullable().optional(),
})

// --- Saved Court Schemas ---
export const createCourtSchema = z.object({
  groupId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(160),
  address: z.string().trim().max(500).nullable().optional(),
  mapsUrl: z.string().trim().url().max(1000).nullable().optional(),
  defaultCourtNumber: z.string().trim().max(80).nullable().optional(),
  hallNumber: z.string().trim().max(80).nullable().optional(),
  surfaceType: z.enum(COURT_SURFACES).default('synthetic'),
  hourlyRateMinor: z.number().int().min(0).default(0),
  currency: z.string().regex(currencyRegex).default('INR'),
  defaultPlayersPerCourt: z.number().int().min(2).max(24).default(4),
  notes: z.string().trim().max(1000).nullable().optional(),
})

export const updateCourtSchema = createCourtSchema.partial()

// --- Session Court ("+ Add Court") Schemas ---
export const sessionCourtInputSchema = z.object({
  courtId: z.string().uuid().nullable().optional(),
  courtName: z.string().trim().min(1).max(160),
  courtNumber: z.string().trim().max(80).nullable().optional(),
  surfaceType: z.enum(COURT_SURFACES).default('synthetic'),
  address: z.string().trim().max(500).nullable().optional(),
  mapsUrl: z.string().trim().url().max(1000).nullable().optional(),
  startTime: z.string().regex(time24Regex).optional(),
  endTime: z.string().regex(time24Regex).optional(),
  courtCostMinor: z.number().int().min(0).default(0),
  addedPlayerSlots: z.number().int().min(1).max(24).default(4),
})

export const addSessionCourtSchema = sessionCourtInputSchema.extend({
  expandMaxPlayers: z.boolean().default(true),
  saveToDirectory: z.boolean().default(false),
})

export const updateSessionCourtSchema = sessionCourtInputSchema.partial()

// --- Recurring Schedule Schemas ---
export const createScheduleSchema = z.object({
  courtId: z.string().uuid().nullable().optional(),
  courtCount: z.number().int().min(1).max(16).default(1),
  title: z.string().trim().min(1).max(160),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(time24Regex),
  endTime: z.string().regex(time24Regex),
  timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
  venue: z.string().trim().min(1).max(255),
  courtDetails: z.string().trim().max(160).nullable().optional(),
  maxPlayers: z.number().int().min(2).max(64),
  maxWaitlistPlayers: z.number().int().min(0).max(64).nullable().optional(),
  pricingMode: z.enum(PRICING_MODES).default('equal_split'),
  baseFeeMinor: z.number().int().min(0).default(0),
  totalCourtCostMinor: z.number().int().min(0).default(0),
  shuttleCostMinor: z.number().int().min(0).default(0),
  currency: z.string().regex(currencyRegex).default('INR'),
  autoCreateDaysBefore: z.number().int().min(1).max(30).default(5),
  isActive: z.boolean().default(true),
})

export const updateScheduleSchema = createScheduleSchema.partial()

// --- Session Schemas ---
export const createSessionSchema = z.object({
  groupId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(160),
  sessionDate: z.string().regex(isoDateRegex),
  startTime: z.string().regex(time24Regex),
  endTime: z.string().regex(time24Regex),
  timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
  venue: z.string().trim().min(1).max(255),
  courtDetails: z.string().trim().max(160).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  maxPlayers: z.number().int().min(2).max(64),
  maxWaitlistPlayers: z.number().int().min(0).max(64).nullable().optional(),
  pricingMode: z.enum(PRICING_MODES).default('equal_split'),
  baseFeeMinor: z.number().int().min(0).default(0),
  totalCourtCostMinor: z.number().int().min(0).default(0),
  shuttleCostMinor: z.number().int().min(0).default(0),
  currency: z.string().regex(currencyRegex).default('INR'),
  paymentUpi: z.string().trim().max(120).nullable().optional(),
  paymentInstructions: z.string().trim().max(1000).nullable().optional(),
  courts: z.array(sessionCourtInputSchema).max(16).optional(),
  creatorIsPlaying: z.boolean().default(true),
})

export const updateSessionSchema = createSessionSchema
  .omit({ groupId: true, courts: true, creatorIsPlaying: true })
  .partial()
  .extend({
    status: z.enum(SESSION_STATUSES).optional(),
  })

// --- RSVP & Pricing Override Schemas ---
export const rsvpSchema = z.object({
  action: z.enum(RSVP_ACTIONS),
  guestName: z.string().trim().min(1).max(120).optional(),
  guestPhone: z.string().trim().max(30).optional(),
})

export const updateParticipantAmountSchema = z.object({
  customAmountMinor: z.number().int().min(0).nullable().optional(),
  adjustmentMinor: z.number().int().default(0),
  adjustmentReason: z.string().trim().max(160).nullable().optional(),
})

// --- Payment Schemas ---
export const submitPaymentSchema = z.object({
  amountPaidMinor: z.number().int().positive(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  transactionRef: z.string().trim().max(120).nullable().optional(),
  receiptUrl: z.string().trim().max(500).nullable().optional(),
  playerNote: z.string().trim().max(500).nullable().optional(),
})

export const rejectPaymentSchema = z.object({
  rejectionReason: z.string().trim().min(2).max(500),
})

export const markPaidSchema = z.object({
  amountPaidMinor: z.number().int().min(0).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).default('cash'),
  playerNote: z.string().trim().max(500).optional(),
})

export const remindPaymentsSchema = z.object({
  participantIds: z.array(z.string().uuid()).optional(),
})

// --- Push Schemas ---
export const webPushSubscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
})

export const mobilePushTokenSchema = z.object({
  platform: z.enum(PUSH_PLATFORMS),
  token: z.string().min(8).max(512),
  deviceName: z.string().trim().max(120).optional(),
})
