export const USER_ROLES = ['admin', 'player'] as const
export type UserRole = (typeof USER_ROLES)[number]

export const GROUP_ROLES = ['admin', 'member'] as const
export type GroupRole = (typeof GROUP_ROLES)[number]

export const PLAYER_LEVELS = ['beginner', 'intermediate', 'proficient'] as const
export type PlayerLevel = (typeof PLAYER_LEVELS)[number]

export const COURT_SURFACES = ['wooden', 'synthetic', 'cement', 'other'] as const
export type CourtSurface = (typeof COURT_SURFACES)[number]

export const PRICING_MODES = ['fixed_per_player', 'equal_split'] as const
export type PricingMode = (typeof PRICING_MODES)[number]

export const SESSION_STATUSES = ['open', 'full', 'locked', 'completed', 'cancelled'] as const
export type SessionStatus = (typeof SESSION_STATUSES)[number]

export const RSVP_STATUSES = ['going', 'waitlist', 'maybe', 'declined'] as const
export type RsvpStatus = (typeof RSVP_STATUSES)[number]

export const RSVP_ACTIONS = ['going', 'maybe', 'declined'] as const
export type RsvpAction = (typeof RSVP_ACTIONS)[number]

export const PAYMENT_STATUSES = [
  'unpaid',
  'pending_approval',
  'paid',
  'rejected',
  'waived',
  'refund_due',
] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

export const PAYMENT_METHODS = ['upi', 'bank_transfer', 'cash', 'other'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const PAYMENT_SUBMISSION_STATUSES = ['pending', 'approved', 'rejected'] as const
export type PaymentSubmissionStatus = (typeof PAYMENT_SUBMISSION_STATUSES)[number]

export const NOTIFICATION_TYPES = [
  'session_invite',
  'rsvp_update',
  'waitlist_joined',
  'waitlist_promoted',
  'court_added',
  'payment_submitted',
  'payment_approved',
  'payment_rejected',
  'payment_reminder',
  'session_cancelled',
] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]

export const PUSH_PLATFORMS = ['expo', 'fcm', 'apns'] as const
export type PushPlatform = (typeof PUSH_PLATFORMS)[number]
