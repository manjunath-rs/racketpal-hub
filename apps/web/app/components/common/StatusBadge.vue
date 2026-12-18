<script setup lang="ts">
import type { PaymentStatus, RsvpStatus, SessionStatus } from '@racketpal/shared'

type BadgeStatus = PaymentStatus | RsvpStatus | SessionStatus

const props = defineProps<{
  status: BadgeStatus
  label?: string
}>()

const meta: Record<BadgeStatus, { text: string; classes: string }> = {
  // Payment statuses
  paid: {
    text: 'Paid',
    classes: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  },
  pending_approval: {
    text: 'Pending Approval',
    classes: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  },
  unpaid: {
    text: 'Unpaid',
    classes: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  },
  rejected: {
    text: 'Rejected',
    classes: 'bg-rose-500/20 text-rose-200 ring-rose-400/40',
  },
  waived: {
    text: 'Waived',
    classes: 'bg-slate-700/60 text-slate-300 ring-slate-600/60',
  },
  refund_due: {
    text: 'Refund Due',
    classes: 'bg-purple-500/15 text-purple-300 ring-purple-500/30',
  },

  // RSVP statuses
  going: {
    text: 'Going',
    classes: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  },
  waitlist: {
    text: 'Waitlist',
    classes: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  },
  maybe: {
    text: 'Maybe',
    classes: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  },
  declined: {
    text: "Can't Make It",
    classes: 'bg-slate-800 text-slate-400 ring-slate-700',
  },

  // Session statuses
  open: {
    text: 'Open',
    classes: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  },
  full: {
    text: 'Full • Waitlist Open',
    classes: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  },
  locked: {
    text: 'Locked',
    classes: 'bg-slate-700/60 text-slate-300 ring-slate-600/60',
  },
  completed: {
    text: 'Completed',
    classes: 'bg-slate-800 text-slate-400 ring-slate-700',
  },
  cancelled: {
    text: 'Cancelled',
    classes: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  },
}

const config = computed(() => meta[props.status])
</script>

<template>
  <span
    :class="[
      'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
      config.classes,
    ]"
  >
    {{ props.label ?? config.text }}
  </span>
</template>
