<script setup lang="ts">
import {
  CalendarPlus,
  CheckCircle2,
  LayoutDashboard,
} from 'lucide-vue-next'
import type { SessionStatus } from '@racketpal/shared'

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

const { request } = useApi()
const { isAuthenticated } = useAuth()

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
            Schedule games, save courts, manage member limits with an automatic waitlist, and mark players Paid or Pending in one place.
          </p>
        </div>

        <div v-if="isAuthenticated" class="flex flex-wrap items-center gap-2">
          <NuxtLink to="/sessions/new">
            <AppButton size="sm">
              <CalendarPlus class="h-4 w-4" />
              New Session
            </AppButton>
          </NuxtLink>
        </div>
      </div>

      <template #footer>
        <div class="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <CheckCircle2 class="h-4 w-4 text-brand-400" />
          <span>Semantic status preview:</span>
          <StatusBadge status="going" />
          <StatusBadge status="waitlist" />
          <StatusBadge status="paid" />
          <StatusBadge status="pending_approval" label="Pending" />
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
          class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <NuxtLink
            :to="`/sessions/${s.id}`"
            class="min-w-0 flex-1 group"
          >
            <p class="text-sm font-semibold text-white group-hover:text-brand-400 transition">
              {{ s.title }}
            </p>
            <p class="mt-0.5 text-xs text-slate-400">
              {{ s.sessionDate }} • {{ s.startTime.slice(0, 5) }}–{{ s.endTime.slice(0, 5) }} • {{ s.venue }}
            </p>
          </NuxtLink>
          <div class="flex flex-wrap items-center gap-2.5 text-xs">
            <span class="text-slate-300">
              <strong>{{ s.goingCount }}/{{ s.maxPlayers }}</strong>
              <template v-if="s.waitlistCount > 0"> (+{{ s.waitlistCount }} WL)</template>
            </span>
            <StatusBadge :status="s.status" />
            <NuxtLink :to="`/sessions/${s.id}/dashboard`">
              <AppButton variant="secondary" size="sm">
                <LayoutDashboard class="h-3.5 w-3.5" />
                Dashboard
              </AppButton>
            </NuxtLink>
          </div>
        </li>
      </ul>
    </AppCard>
  </div>
</template>
