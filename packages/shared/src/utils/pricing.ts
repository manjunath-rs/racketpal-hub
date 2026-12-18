import type { PricingMode, RsvpStatus } from '../types/enums.js'

export interface SessionPricingConfig {
  pricingMode: PricingMode
  baseFeeMinor: number
  totalCourtCostMinor: number
  shuttleCostMinor: number
  /** Rounding increment in minor units for equal_split ceiling (default: 100 = nearest ₹1 / $1) */
  roundToMinorUnit?: number
}

export interface ParticipantPricingInput {
  id: string
  rsvpStatus: RsvpStatus
  /** Absolute override (nullable). Excluded from equal_split divisor and subtracted from pool. */
  customAmountMinor?: number | null
  /** Relative adjustment in minor units (e.g., -5000 for shuttlecock discount, +5000 guest fee). */
  adjustmentMinor?: number
}

export interface ParticipantPricingResult {
  id: string
  computedAmountDueMinor: number
  baseShareMinor: number
  adjustmentMinor: number
  isCustomOverride: boolean
}

/**
 * Pure deterministic cost-splitting engine shared between Express API, Nuxt Web, and Mobile.
 * All values are integer minor units (e.g., paise / cents) to prevent floating-point drift.
 */
export function calculateSessionPricing(
  config: SessionPricingConfig,
  participants: readonly ParticipantPricingInput[],
): ParticipantPricingResult[] {
  const roundStep = config.roundToMinorUnit ?? 100
  const going = participants.filter((p) => p.rsvpStatus === 'going')

  let equalSplitBaseShare = 0
  if (config.pricingMode === 'equal_split') {
    const totalPool = Math.max(0, config.totalCourtCostMinor + config.shuttleCostMinor)
    const overridesSum = going.reduce(
      (sum, p) => (p.customAmountMinor != null ? sum + Math.max(0, p.customAmountMinor) : sum),
      0,
    )
    const splitTargets = going.filter((p) => p.customAmountMinor == null)
    const remainingPool = Math.max(0, totalPool - overridesSum)

    if (splitTargets.length > 0 && remainingPool > 0) {
      const rawPerPlayer = remainingPool / splitTargets.length
      equalSplitBaseShare =
        roundStep > 1
          ? Math.ceil(rawPerPlayer / roundStep) * roundStep
          : Math.ceil(rawPerPlayer)
    }
  }

  return participants.map((p) => {
    if (p.rsvpStatus !== 'going') {
      return {
        id: p.id,
        computedAmountDueMinor: 0,
        baseShareMinor: 0,
        adjustmentMinor: 0,
        isCustomOverride: false,
      }
    }

    if (p.customAmountMinor != null) {
      const clamped = Math.max(0, Math.trunc(p.customAmountMinor))
      return {
        id: p.id,
        computedAmountDueMinor: clamped,
        baseShareMinor: clamped,
        adjustmentMinor: 0,
        isCustomOverride: true,
      }
    }

    const baseShareMinor =
      config.pricingMode === 'fixed_per_player'
        ? Math.max(0, Math.trunc(config.baseFeeMinor))
        : equalSplitBaseShare
    const adjustmentMinor = Math.trunc(p.adjustmentMinor ?? 0)
    const computedAmountDueMinor = Math.max(0, baseShareMinor + adjustmentMinor)

    return {
      id: p.id,
      computedAmountDueMinor,
      baseShareMinor,
      adjustmentMinor,
      isCustomOverride: false,
    }
  })
}

export function formatMinorMoney(amountMinor: number, currency = 'INR', locale = 'en-IN'): string {
  const major = amountMinor / 100
  const hasDecimals = amountMinor % 100 !== 0
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(major)
}
