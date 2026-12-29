<script setup lang="ts">
import { Calendar, Clock, ExternalLink, MapPin, Users } from 'lucide-vue-next'
import type { SessionBookedCourt } from '~/components/courts/SessionCourtsList.vue'
import type { WaitlistParticipant } from '~/components/sessions/WaitlistPanel.vue'
import type { PaymentStatus, PricingMode, RsvpStatus, SessionStatus } from '@racketpal/shared'

definePageMeta({ layout: 'public' })

interface PublicInviteResponse {
  session: {
    id: string
    title: string
    sessionDate: string
    startTime: string
    endTime: string
    venue: string
    courtDetails: string | null
    notes: string | null
    maxPlayers: number
    maxWaitlistPlayers: number | null
    pricingMode: PricingMode
    currency: string
    status: SessionStatus
    inviteToken: string
  }
  creatorName: string
  courts: SessionBookedCourt[]
  going: Array<{
    id: string
    displayName: string
    paymentStatus: PaymentStatus
    isGuest: boolean
  }>
  waitlist: WaitlistParticipant[]
  myParticipant: {
    id: string
    rsvpStatus: RsvpStatus
    waitlistPosition: number | null
    computedAmountDueMinor: number
    paymentStatus: PaymentStatus
  } | null
  estimatedPerPlayerMinor: number
  sessionSummary: {
    status: SessionStatus
    goingCount: number
    maxPlayers: number
    waitlistCount: number
  }
}

const route = useRoute()
const { request } = useApi()
const { isAuthenticated } = useAuth()

const token = computed(() => String(route.params.token))

// SSR-enabled fetch for WhatsApp Open Graph rich link previews!
const { data, pending, error, refresh } = await useAsyncData<PublicInviteResponse>(
  () => `invite-${token.value}`,
  () => request<PublicInviteResponse>(`/invites/${token.value}`),
)

async function refreshClientContext() {
  if (!data.value) return
  try {
    data.value = await request<PublicInviteResponse>(`/invites/${token.value}`)
  } catch {
    // keep existing SSR data if client refresh fails
  }
}

// Re-fetch on client when auth state settles (e.g. after fetchMe or Sign In)
onMounted(() => {
  if (isAuthenticated.value) {
    void refreshClientContext()
  }
})

watch(isAuthenticated, () => {
  void refreshClientContext()
})

function paymentBadgeProps(status: PaymentStatus): { status: PaymentStatus; label?: string } {
  if (status === 'paid') return { status: 'paid', label: 'Paid' }
  if (status === 'waived') return { status: 'waived', label: 'Waived' }
  if (status === 'refund_due') return { status: 'refund_due', label: 'Refund Due' }
  return { status: 'pending_approval', label: 'Pending' }
}

useSeoMeta({
  title: () => (data.value ? `${data.value.session.title} — RacketPalHub` : 'Badminton Invite — RacketPalHub'),
  ogTitle: () =>
    data.value
      ? `🏸 ${data.value.session.title} (${data.value.session.sessionDate})`
      : 'Badminton Session Invite — RacketPalHub',
  ogDescription: () =>
    data.value
      ? `${data.value.session.startTime.slice(0, 5)}–${data.value.session.endTime.slice(0, 5)} at ${data.value.session.venue} • ${data.value.sessionSummary.goingCount}/${data.value.sessionSummary.maxPlayers} confirmed`
      : 'Join this badminton session on RacketPalHub.',
})

async function handleRsvpUpdated() {
  if (!data.value) {
    await refresh()
    return
  }
  data.value = await request<PublicInviteResponse>(`/invites/${token.value}`)
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-center justify-between">
      <NuxtLink to="/" class="inline-flex transition-opacity hover:opacity-90">
        <AppLogo size="sm" />
      </NuxtLink>
      <NuxtLink v-if="data" :to="`/sessions/${data.session.id}`" class="text-xs font-semibold text-emerald-700 hover:underline dark:text-brand-400">
        Open Full Session Hub →
      </NuxtLink>
    </div>

    <div v-if="pending" class="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white/60 dark:border-slate-800 dark:bg-surface-900/50" />

    <AppCard v-else-if="error || !data" title="Invite Not Found">
      <p class="text-sm text-slate-600 dark:text-slate-400">
        This badminton invite link is invalid or the session has been removed.
      </p>
    </AppCard>

    <template v-else>
      <AppCard class="court-hero-accent">
        <div class="relative flex flex-wrap items-start justify-between gap-2">
          <div>
            <p class="text-xs font-medium text-emerald-700 dark:text-brand-400">
              Organized by {{ data.creatorName }}
            </p>
            <h1 class="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {{ data.session.title }}
            </h1>
          </div>
          <StatusBadge :status="data.sessionSummary.status" />
        </div>

        <div class="relative mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-300">
          <p class="flex items-center gap-2">
            <Calendar class="h-4 w-4 text-emerald-600 dark:text-brand-400" />
            <span>{{ data.session.sessionDate }}</span>
            <Clock class="ml-2 h-4 w-4 text-emerald-600 dark:text-brand-400" />
            <span>{{ data.session.startTime.slice(0, 5) }} – {{ data.session.endTime.slice(0, 5) }}</span>
          </p>
          <p class="flex items-center gap-2">
            <MapPin class="h-4 w-4 text-emerald-600 dark:text-brand-400" />
            <span>
              {{ data.session.venue }}
              <template v-if="data.session.courtDetails"> — {{ data.session.courtDetails }}</template>
            </span>
          </p>
          <p class="flex items-center gap-2">
            <Users class="h-4 w-4 text-emerald-600 dark:text-brand-400" />
            <span>
              <strong>{{ data.sessionSummary.goingCount }} / {{ data.sessionSummary.maxPlayers }}</strong>
              confirmed
              <template v-if="data.sessionSummary.waitlistCount > 0">
                • {{ data.sessionSummary.waitlistCount }} on waitlist
              </template>
            </span>
          </p>
        </div>

        <div v-if="data.courts.length > 0" class="relative mt-4 space-y-1.5 border-t border-slate-200/80 pt-3 dark:border-slate-800">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Booked Courts ({{ data.courts.length }})
          </p>
          <div
            v-for="c in data.courts"
            :key="c.id"
            class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100/80 px-3 py-2 text-xs dark:bg-surface-950/70"
          >
            <span class="text-slate-800 dark:text-slate-200">
              {{ c.courtName }}<template v-if="c.courtNumber"> • {{ c.courtNumber }}</template>
              <span class="ml-1.5 capitalize text-emerald-700 dark:text-brand-400">({{ c.surfaceType }})</span>
            </span>
            <a
              v-if="c.mapsUrl"
              :href="c.mapsUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-brand-400"
            >
              Maps
              <ExternalLink class="h-3 w-3" />
            </a>
          </div>
        </div>

        <p v-if="data.session.notes" class="relative mt-4 rounded-xl bg-slate-100/80 px-3.5 py-2.5 text-xs text-slate-700 dark:bg-surface-950/70 dark:text-slate-300">
          {{ data.session.notes }}
        </p>
      </AppCard>

      <SessionsRsvpBar
        :session-id="data.session.id"
        :session-status="data.sessionSummary.status"
        :going-count="data.sessionSummary.goingCount"
        :max-players="data.sessionSummary.maxPlayers"
        :waitlist-count="data.sessionSummary.waitlistCount"
        :max-waitlist-players="data.session.maxWaitlistPlayers"
        :current-rsvp="data.myParticipant?.rsvpStatus"
        :current-waitlist-position="data.myParticipant?.waitlistPosition"
        @updated="handleRsvpUpdated"
      />

      <AppCard :title="`Confirmed Players (${data.going.length}/${data.sessionSummary.maxPlayers})`">
        <div v-if="data.going.length === 0" class="py-3 text-center text-xs text-slate-500">
          Be the first to claim a spot!
        </div>
        <ul v-else class="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          <li
            v-for="(player, idx) in data.going"
            :key="player.id"
            class="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 text-sm"
          >
            <span class="text-slate-800 dark:text-slate-200">
              <span class="mr-2 text-xs text-slate-400 dark:text-slate-500">{{ idx + 1 }}.</span>
              {{ player.displayName }}
            </span>
            <StatusBadge v-bind="paymentBadgeProps(player.paymentStatus)" />
          </li>
        </ul>
      </AppCard>

      <SessionsWaitlistPanel
        v-if="data.waitlist.length > 0"
        :waitlist="data.waitlist"
        :max-waitlist-players="data.session.maxWaitlistPlayers"
      />
    </template>
  </div>
</template>
