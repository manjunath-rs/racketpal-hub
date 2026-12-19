<script setup lang="ts">
import {
  CalendarPlus,
  CheckCircle2,
  MapPin,
  Receipt,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-vue-next'
import type { SessionStatus } from '@racketpal/shared'

interface HealthResponse {
  status: string
  service: string
  version: string
  db: 'up' | 'down' | 'skipped'
  timestamp: string
}

interface SessionListItem {
  id: string
  title: string
  sessionDate: string
  startTime: string
  endTime: string
  venue: string
  maxPlayers: number
  goingCount: number
  waitlistCount: number
  courtsCount: number
  status: SessionStatus
}

const { baseURL, request } = useApi()
const { isAuthenticated } = useAuth()
const { format } = useMoney()

const { data: health, status, refresh } = await useAsyncData<HealthResponse | null>(
  'api-health',
  async () => {
    try {
      return await request<HealthResponse>('/health')
    } catch {
      return null
    }
  },
  { server: false },
)

const { data: mySessions } = await useAsyncData<SessionListItem[]>(
  'dashboard-sessions',
  async () => {
    if (!isAuthenticated.value) return []
    try {
      const res = await request<{ sessions: SessionListItem[] }>('/sessions')
      return res.sessions
    } catch {
      return []
    }
  },
  { watch: [isAuthenticated], server: false },
)

const features = [
  {
    icon: MapPin,
    title: 'Saved Courts & Multi-Court Expansion',
    body: 'Save your favorite badminton courts with Google Maps links & hourly rates. Add an extra court mid-week when the waitlist fills up.',
  },
  {
    icon: Users,
    title: 'Fixed Cap & Automatic FIFO Waitlist',
    body: 'Lock exact player limits per court. Extra friends queue automatically and get instant notifications when a spot opens.',
  },
  {
    icon: Wallet,
    title: 'Flexible Splits & Custom Adjustments',
    body: `Split court + shuttle fees equally or set fixed fees like ${format(20000)}, with custom discounts for shuttle contributors or guest fees.`,
  },
  {
    icon: Receipt,
    title: 'Manual Payment Proof & One-Tap Approval',
    body: 'Friends pay via UPI/bank/cash, click "I Paid" with receipt screenshot & Ref ID, and organizers approve or reject in one tap.',
  },
]
</script>

<template>
  <div class="space-y-6">
    <AppCard>
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="max-w-xl">
          <p class="text-xs font-semibold uppercase tracking-wider text-brand-400">
            Express 5 API • Nuxt 4 • Tailwind CSS v4
          </p>
          <h1 class="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Organize badminton games without the group-chat chaos.
          </h1>
          <p class="mt-2 text-sm text-slate-400">
            Create friend groups, save courts, enforce player limits with an automatic waitlist, and verify every UPI or cash payment in one place.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <NuxtLink v-if="isAuthenticated" to="/sessions/new">
            <AppButton size="sm">
              <CalendarPlus class="h-4 w-4" />
              New Session
            </AppButton>
          </NuxtLink>
          <AppButton
            variant="secondary"
            size="sm"
            :loading="status === 'pending'"
            @click="() => refresh()"
          >
            <RefreshCw class="h-3.5 w-3.5" />
            Check API Health
          </AppButton>
        </div>
      </div>

      <div class="mt-5 flex flex-wrap items-center gap-2.5 text-xs">
        <span class="rounded-lg bg-surface-950 px-3 py-1.5 font-mono text-slate-400 ring-1 ring-slate-800">
          API: {{ baseURL }}
        </span>
        <StatusBadge
          v-if="health?.status === 'ok'"
          status="open"
          :label="`API Online • DB: ${health.db}`"
        />
        <StatusBadge
          v-else-if="status === 'pending'"
          status="pending_approval"
          label="Checking API..."
        />
        <StatusBadge
          v-else
          status="unpaid"
          label="API Offline (run npm run dev:api)"
        />
      </div>

      <template #footer>
        <div class="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <CheckCircle2 class="h-4 w-4 text-brand-400" />
          <span>Semantic status preview:</span>
          <StatusBadge status="going" />
          <StatusBadge status="waitlist" />
          <StatusBadge status="paid" />
          <StatusBadge status="pending_approval" />
          <StatusBadge status="unpaid" />
          <StatusBadge status="refund_due" />
        </div>
      </template>
    </AppCard>

    <AppCard
      v-if="isAuthenticated"
      title="Your Badminton Sessions"
      subtitle="Open any session to share invites, manage the waitlist, or add another court."
    >
      <template #actions>
        <NuxtLink to="/sessions/new">
          <AppButton size="sm">
            <CalendarPlus class="h-3.5 w-3.5" />
            Schedule Session
          </AppButton>
        </NuxtLink>
      </template>

      <div v-if="!mySessions || mySessions.length === 0" class="py-4 text-center text-xs text-slate-400">
        No upcoming sessions yet. Schedule your first match to get a shareable WhatsApp invite link!
      </div>

      <ul v-else class="divide-y divide-slate-800/80">
        <li
          v-for="s in mySessions"
          :key="s.id"
          class="py-3 first:pt-0 last:pb-0"
        >
          <NuxtLink
            :to="`/sessions/${s.id}`"
            class="flex flex-wrap items-center justify-between gap-3 group"
          >
            <div>
              <p class="text-sm font-semibold text-white group-hover:text-brand-400 transition">
                {{ s.title }}
              </p>
              <p class="mt-0.5 text-xs text-slate-400">
                {{ s.sessionDate }} • {{ s.startTime.slice(0, 5) }}–{{ s.endTime.slice(0, 5) }} • {{ s.venue }}
              </p>
            </div>
            <div class="flex items-center gap-2.5 text-xs">
              <span class="text-slate-300">
                <strong>{{ s.goingCount }}/{{ s.maxPlayers }}</strong>
                <template v-if="s.waitlistCount > 0"> (+{{ s.waitlistCount }} WL)</template>
              </span>
              <StatusBadge :status="s.status" />
            </div>
          </NuxtLink>
        </li>
      </ul>
    </AppCard>

    <section class="grid gap-4 sm:grid-cols-2">
      <AppCard v-for="item in features" :key="item.title">
        <div class="flex items-start gap-3.5">
          <span
            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400 ring-1 ring-brand-500/25"
          >
            <component :is="item.icon" class="h-5 w-5" />
          </span>
          <div>
            <h2 class="text-sm font-semibold text-white">
              {{ item.title }}
            </h2>
            <p class="mt-1.5 text-sm leading-relaxed text-slate-400">
              {{ item.body }}
            </p>
          </div>
        </div>
      </AppCard>
    </section>
  </div>
</template>
