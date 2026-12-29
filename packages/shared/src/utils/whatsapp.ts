import { formatMinorMoney } from './pricing.js'

export interface SessionInviteShareInput {
  title: string
  dateLabel: string
  timeLabel: string
  venue: string
  courtsSummary?: string
  mapsUrl?: string | null
  goingCount: number
  maxPlayers: number
  estimatedFeeMinor?: number
  currency?: string
  inviteUrl: string
}

export interface PaymentConfirmationShareInput {
  creatorName: string
  sessionTitle: string
  dateLabel: string
  amountPaidMinor: number
  currency?: string
  paymentMethodLabel: string
  transactionRef?: string | null
  hasReceipt?: boolean
  approvalUrl: string
}

export interface UnpaidPlayerItem {
  name: string
  amountDueMinor: number
  note?: string | null
}

export interface PaymentReminderShareInput {
  sessionTitle: string
  dateLabel: string
  unpaidPlayers: readonly UnpaidPlayerItem[]
  currency?: string
  paymentUpi?: string | null
  sessionUrl: string
}

export function buildWhatsAppUrl(message: string, phone?: string | null): string {
  const encoded = encodeURIComponent(message)
  const sanitizedPhone = phone?.replace(/[^\d]/g, '')
  if (sanitizedPhone && sanitizedPhone.length >= 8) {
    return `https://wa.me/${sanitizedPhone}?text=${encoded}`
  }
  return `https://wa.me/?text=${encoded}`
}

export function formatSessionInviteMessage(input: SessionInviteShareInput): string {
  const spotsLeft = Math.max(0, input.maxPlayers - input.goingCount)
  const slotNote =
    spotsLeft > 0
      ? `${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} left; waitlist opens once full`
      : 'Full — waitlist open'
  const locationLine = input.courtsSummary
    ? `📍 ${input.venue} — ${input.courtsSummary}`
    : `📍 ${input.venue}`

  const lines = [
    `🏸 *${input.title}*`,
    `📅 ${input.dateLabel} • ${input.timeLabel}`,
    locationLine,
  ]

  if (input.mapsUrl) {
    lines.push(`🗺️ Map: ${input.mapsUrl}`)
  }

  lines.push(`👥 Slots: ${input.goingCount} / ${input.maxPlayers} confirmed (${slotNote})`)
  if (input.estimatedFeeMinor && input.estimatedFeeMinor > 0) {
    lines.push(
      `💰 Est. Fee: ${formatMinorMoney(input.estimatedFeeMinor, input.currency ?? 'INR')} / player`,
    )
  }
  lines.push('', 'Confirm your spot here:', input.inviteUrl)

  return lines.join('\n')
}

export function formatPaymentConfirmationMessage(input: PaymentConfirmationShareInput): string {
  const amount = formatMinorMoney(input.amountPaidMinor, input.currency ?? 'INR')
  const lines = [
    `Hi ${input.creatorName}! I've paid *${amount}* for *${input.sessionTitle}* (${input.dateLabel}).`,
    `• Method: ${input.paymentMethodLabel}`,
  ]

  if (input.transactionRef) {
    lines.push(`• Ref ID: ${input.transactionRef}`)
  }
  if (input.hasReceipt) {
    lines.push('• Proof uploaded on RacketPalHub')
  }

  lines.push('', 'Please approve my payment here:', input.approvalUrl)
  return lines.join('\n')
}

export function formatPaymentReminderMessage(input: PaymentReminderShareInput): string {
  const currency = input.currency ?? 'INR'
  const lines = [
    `🏸 *Payment Reminder — ${input.sessionTitle} (${input.dateLabel})*`,
    '',
    'Pending payments:',
    ...input.unpaidPlayers.map((p) => {
      const amt = formatMinorMoney(p.amountDueMinor, currency)
      return p.note ? `• ${p.name} — ${amt} (${p.note})` : `• ${p.name} — ${amt}`
    }),
    '',
  ]

  if (input.paymentUpi) {
    lines.push(`💳 Pay via UPI: \`${input.paymentUpi}\``)
  }

  lines.push('Once paid, tap "I Paid" here so I can confirm:', input.sessionUrl)
  return lines.join('\n')
}
