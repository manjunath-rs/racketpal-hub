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
    classes:
      'bg-emerald-500/12 text-emerald-700 ring-emerald-600/25 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  },
  pending_approval: {
    text: 'Pending Approval',
    classes:
      'bg-amber-500/12 text-amber-800 ring-amber-600/25 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  },
  unpaid: {
    text: 'Unpaid',
    classes:
      'bg-rose-500/12 text-rose-700 ring-rose-600/25 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
  },
  rejected: {
    text: 'Rejected',
    classes:
      'bg-rose-500/15 text-rose-800 ring-rose-500/35 dark:bg-rose-500/20 dark:text-rose-200 dark:ring-rose-400/40',
  },
  waived: {
    text: 'Waived',
    classes:
      'bg-slate-200/80 text-slate-700 ring-slate-300 dark:bg-slate-700/60 dark:text-slate-300 dark:ring-slate-600/60',
  },
  refund_due: {
    text: 'Refund Due',
    classes:
      'bg-purple-500/12 text-purple-700 ring-purple-600/25 dark:bg-purple-500/15 dark:text-purple-300 dark:ring-purple-500/30',
  },

  // RSVP statuses
  going: {
    text: 'Going',
    classes:
      'bg-emerald-500/12 text-emerald-700 ring-emerald-600/25 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  },
  waitlist: {
    text: 'Waitlist',
    classes:
      'bg-amber-500/12 text-amber-800 ring-amber-600/25 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  },
  maybe: {
    text: 'Maybe',
    classes:
      'bg-sky-500/12 text-sky-700 ring-sky-600/25 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30',
  },
  declined: {
    text: "Can't Make It",
    classes:
      'bg-slate-200/70 text-slate-600 ring-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700',
  },

  // Session statuses
  open: {
    text: 'Open',
    classes:
      'bg-emerald-500/12 text-emerald-700 ring-emerald-600/25 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  },
  full: {
    text: 'Full • Waitlist Open',
    classes:
      'bg-amber-500/12 text-amber-800 ring-amber-600/25 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  },
  locked: {
    text: 'Locked',
    classes:
      'bg-slate-200/80 text-slate-700 ring-slate-300 dark:bg-slate-700/60 dark:text-slate-300 dark:ring-slate-600/60',
  },
  completed: {
    text: 'Completed',
    classes:
      'bg-slate-200/70 text-slate-600 ring-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700',
  },
  cancelled: {
    text: 'Cancelled',
    classes:
      'bg-rose-500/12 text-rose-700 ring-rose-600/25 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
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
