import { describe, expect, it } from 'vitest'
import {
  buildWhatsAppUrl,
  formatPaymentConfirmationMessage,
  formatPaymentReminderMessage,
  formatSessionInviteMessage,
} from '../src/utils/whatsapp.js'

describe('whatsapp share formatters', () => {
  it('builds wa.me URL with and without phone number', () => {
    const general = buildWhatsAppUrl('Hello & welcome!')
    expect(general).toBe('https://wa.me/?text=Hello%20%26%20welcome!')

    const direct = buildWhatsAppUrl('Paid ₹200', '+91 98765-43210')
    expect(direct).toBe('https://wa.me/919876543210?text=Paid%20%E2%82%B9200')
  })

  it('formats multi-court session invite with Google Maps link', () => {
    const msg = formatSessionInviteMessage({
      title: 'Saturday Morning Smash',
      dateLabel: 'Sat, 20 Dec 2026',
      timeLabel: '7:00 – 9:00 AM',
      venue: 'PlayArena Badminton',
      courtsSummary: 'Court 3 & Court 4 (Wooden)',
      mapsUrl: 'https://maps.google.com/?q=PlayArena',
      goingCount: 6,
      maxPlayers: 10,
      estimatedFeeMinor: 20000,
      inviteUrl: 'https://racketpal.app/invite/abc123',
    })

    expect(msg).toContain('Court 3 & Court 4 (Wooden)')
    expect(msg).toContain('https://maps.google.com/?q=PlayArena')
    expect(msg).toContain('6 / 10 confirmed (4 spots left')
    expect(msg).toContain('https://racketpal.app/invite/abc123')
  })

  it('formats payment confirmation ping and unpaid reminder', () => {
    const confirmMsg = formatPaymentConfirmationMessage({
      creatorName: 'Rahul',
      sessionTitle: 'Saturday Smash',
      dateLabel: '20 Dec',
      amountPaidMinor: 15000,
      paymentMethodLabel: 'UPI',
      transactionRef: '435289102345',
      hasReceipt: true,
      approvalUrl: 'https://racketpal.app/sessions/s1#approvals',
    })
    expect(confirmMsg).toContain('Hi Rahul!')
    expect(confirmMsg).toContain('435289102345')
    expect(confirmMsg).toContain('Proof uploaded on RacketPalHub')

    const reminderMsg = formatPaymentReminderMessage({
      sessionTitle: 'Saturday Smash',
      dateLabel: '20 Dec',
      unpaidPlayers: [{ name: 'Vikram', amountDueMinor: 25000, note: '+₹50 guest' }],
      paymentUpi: 'rahul@okaxis',
      sessionUrl: 'https://racketpal.app/invite/abc',
    })
    expect(reminderMsg).toContain('Vikram')
    expect(reminderMsg).toContain('rahul@okaxis')
  })
})
