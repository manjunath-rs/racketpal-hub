import { describe, expect, it } from 'vitest'
import { calculateSessionPricing, formatMinorMoney } from '../src/utils/pricing.js'

describe('calculateSessionPricing', () => {
  it('calculates fixed_per_player fee with custom discount and guest surcharge', () => {
    const results = calculateSessionPricing(
      {
        pricingMode: 'fixed_per_player',
        baseFeeMinor: 20000, // ₹200
        totalCourtCostMinor: 0,
        shuttleCostMinor: 0,
      },
      [
        { id: 'p1', rsvpStatus: 'going' },
        { id: 'p2', rsvpStatus: 'going', adjustmentMinor: -5000 }, // -₹50 shuttlecocks
        { id: 'p3', rsvpStatus: 'going', adjustmentMinor: 5000 }, // +₹50 guest fee
        { id: 'p4', rsvpStatus: 'waitlist' },
        { id: 'p5', rsvpStatus: 'maybe' },
        { id: 'p6', rsvpStatus: 'declined' },
      ],
    )

    expect(results.find((r) => r.id === 'p1')?.computedAmountDueMinor).toBe(20000)
    expect(results.find((r) => r.id === 'p2')?.computedAmountDueMinor).toBe(15000)
    expect(results.find((r) => r.id === 'p3')?.computedAmountDueMinor).toBe(25000)
    expect(results.find((r) => r.id === 'p4')?.computedAmountDueMinor).toBe(0)
    expect(results.find((r) => r.id === 'p5')?.computedAmountDueMinor).toBe(0)
    expect(results.find((r) => r.id === 'p6')?.computedAmountDueMinor).toBe(0)
  })

  it('rounds equal_split up to nearest major currency unit (₹1) for indivisible pools', () => {
    const results = calculateSessionPricing(
      {
        pricingMode: 'equal_split',
        baseFeeMinor: 0,
        totalCourtCostMinor: 100000, // ₹1000
        shuttleCostMinor: 0,
      },
      [
        { id: 'p1', rsvpStatus: 'going' },
        { id: 'p2', rsvpStatus: 'going' },
        { id: 'p3', rsvpStatus: 'going' },
      ],
    )

    // 100000 / 3 = 33333.33 -> ceil to nearest 100 -> 33400 (₹334)
    expect(results.every((r) => r.computedAmountDueMinor === 33400)).toBe(true)
  })

  it('subtracts absolute customAmountMinor overrides from pool before splitting remainder', () => {
    const results = calculateSessionPricing(
      {
        pricingMode: 'equal_split',
        baseFeeMinor: 0,
        totalCourtCostMinor: 100000, // ₹1000
        shuttleCostMinor: 20000, // ₹200 -> total ₹1200
      },
      [
        { id: 'p1', rsvpStatus: 'going', customAmountMinor: 0 }, // Free birthday guest
        { id: 'p2', rsvpStatus: 'going', customAmountMinor: 30000 }, // Custom ₹300
        { id: 'p3', rsvpStatus: 'going' }, // Splits remaining ₹900 / 2 = ₹450
        { id: 'p4', rsvpStatus: 'going', adjustmentMinor: -5000 }, // ₹450 - ₹50 = ₹400
      ],
    )

    expect(results.find((r) => r.id === 'p1')?.computedAmountDueMinor).toBe(0)
    expect(results.find((r) => r.id === 'p2')?.computedAmountDueMinor).toBe(30000)
    expect(results.find((r) => r.id === 'p3')?.computedAmountDueMinor).toBe(45000)
    expect(results.find((r) => r.id === 'p4')?.computedAmountDueMinor).toBe(40000)
  })

  it('clamps negative adjusted amounts to zero', () => {
    const [res] = calculateSessionPricing(
      {
        pricingMode: 'fixed_per_player',
        baseFeeMinor: 10000,
        totalCourtCostMinor: 0,
        shuttleCostMinor: 0,
      },
      [{ id: 'p1', rsvpStatus: 'going', adjustmentMinor: -25000 }],
    )
    expect(res?.computedAmountDueMinor).toBe(0)
  })

  it('formats minor units into INR currency strings', () => {
    expect(formatMinorMoney(20000, 'INR', 'en-IN')).toContain('200')
    expect(formatMinorMoney(15050, 'INR', 'en-IN')).toContain('150.50')
  })
})
