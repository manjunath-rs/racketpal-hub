import { calculateSessionPricing } from '@racketpal/shared'
import { eq } from 'drizzle-orm'
import { db, sessionParticipants, sessions } from '../db/index.js'

export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]
export type DbOrTx = typeof db | DbTx

/**
 * Recomputes and persists `computedAmountDueMinor` for all participants of a session
 * using the shared deterministic minor-unit pricing engine.
 * Preserves existing `paid` / `waived` / `refund_due` statuses without silently un-paying players.
 */
export async function recalculateSessionPricingTx(tx: DbOrTx, sessionId: string) {
  const [session] = await tx
    .select({
      id: sessions.id,
      pricingMode: sessions.pricingMode,
      baseFeeMinor: sessions.baseFeeMinor,
      totalCourtCostMinor: sessions.totalCourtCostMinor,
      shuttleCostMinor: sessions.shuttleCostMinor,
    })
    .from(sessions)
    .where(eq(sessions.id, sessionId))
    .limit(1)

  if (!session) return []

  const participants = await tx
    .select({
      id: sessionParticipants.id,
      rsvpStatus: sessionParticipants.rsvpStatus,
      customAmountMinor: sessionParticipants.customAmountMinor,
      adjustmentMinor: sessionParticipants.adjustmentMinor,
      computedAmountDueMinor: sessionParticipants.computedAmountDueMinor,
    })
    .from(sessionParticipants)
    .where(eq(sessionParticipants.sessionId, sessionId))

  const calculated = calculateSessionPricing(
    {
      pricingMode: session.pricingMode,
      baseFeeMinor: session.baseFeeMinor,
      totalCourtCostMinor: session.totalCourtCostMinor,
      shuttleCostMinor: session.shuttleCostMinor,
    },
    participants,
  )

  const currentMap = new Map(participants.map((p) => [p.id, p.computedAmountDueMinor]))
  const now = new Date()

  for (const item of calculated) {
    if (currentMap.get(item.id) !== item.computedAmountDueMinor) {
      await tx
        .update(sessionParticipants)
        .set({
          computedAmountDueMinor: item.computedAmountDueMinor,
          updatedAt: now,
        })
        .where(eq(sessionParticipants.id, item.id))
    }
  }

  return calculated
}
