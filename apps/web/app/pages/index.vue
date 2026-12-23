<script setup lang="ts">
import {
  CalendarPlus,
  LayoutDashboard,
  LogIn,
  UserPlus,
} from 'lucide-vue-next'
import type { RsvpStatus, SessionStatus } from '@racketpal/shared'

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
  myRsvpStatus?: RsvpStatus | null
  myWaitlistPosition?: number | null
}

type SessionFilter = 'upcoming' | 'past' | 'all'

const { request } = useApi()
const { isAuthenticated, isAdmin } = useAuth()
const { openLogin, openRegister } = useLoginModal()

const activeFilter = ref<SessionFilter>('upcoming')
const hasInitializedFilter = ref(false)

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const todayIso = computed(() => formatLocalIsoDate(new Date()))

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

const allSessions = computed(() => mySessions.value ?? [])

function isUpcomingSession(s: SessionListItem): boolean {
  return s.sessionDate >= todayIso.value && s.status !== 'completed' && s.status !== 'cancelled'
}

const upcomingSessions = computed(() => allSessions.value.filter(isUpcomingSession))
const pastSessions = computed(() => allSessions.value.filter((s) => !isUpcomingSession(s)))

watch(
  allSessions,
  (list) => {
    if (!hasInitializedFilter.value && list.length > 0) {
      activeFilter.value = upcomingSessions.value.length > 0 ? 'upcoming' : 'all'
      hasInitializedFilter.value = true
    }
  },
  { immediate: true },
)

const filterTabs = computed<Array<{ key: SessionFilter; label: string; count: number }>>(() => [
  { key: 'upcoming', label: 'Upcoming', count: upcomingSessions.value.length },
  { key: 'past', label: 'Past', count: pastSessions.value.length },
  { key: 'all', label: 'All', count: allSessions.value.length },
])

const visibleSessions = computed(() => {
  if (activeFilter.value === 'upcoming') return upcomingSessions.value
  if (activeFilter.value === 'past') return pastSessions.value
  return allSessions.value
})

function myRsvpLabel(s: SessionListItem): string | undefined {
  if (s.myRsvpStatus === 'waitlist' && s.myWaitlistPosition != null) {
    return `Waitlist #${s.myWaitlistPosition}`
  }
  if (s.myRsvpStatus === 'going') return "You're Going"
  return undefined
}
</script>

<template>
  <div class="space-y-6">
    <AppCard>
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="max-w-xl">
          <p class="text-xs font-semibold uppercase tracking-wider text-brand-400">
            Badminton Club Hub
          </p>
          <h1 class="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Organize badminton games without the group-chat chaos.
          </h1>
          <p class="mt-2 text-sm text-slate-400">
            Schedule club matches, manage courts and player limits with an automatic FIFO waitlist, and track Paid or Pending status in one place.
          </p>
        </div>

        <div v-if="isAuthenticated && isAdmin" class="flex flex-wrap items-center gap-2">
          <NuxtLink to="/sessions/new">
            <AppButton size="sm">
              <CalendarPlus class="h-4 w-4" />
              New Session
            </AppButton>
          </NuxtLink>
        </div>

        <div v-else-if="!isAuthenticated" class="flex flex-wrap items-center gap-2">
          <AppButton size="sm" @click="openLogin()">
            <LogIn class="h-4 w-4" />
            Sign In
          </AppButton>
          <AppButton variant="secondary" size="sm" @click="openRegister()">
            <UserPlus class="h-4 w-4" />
            Create Account
          </AppButton>
        </div>
      </div>
    </AppCard>

    <AppCard
      v-if="isAuthenticated"
      title="Your Badminton Sessions"
      :subtitle="
        isAdmin
          ? 'Open any session to share invites, manage the waitlist, or add another court.'
          : 'Tap any session to RSVP, check your waitlist position, or view the player roster.'
      "
    >
      <template v-if="allSessions.length > 0" #actions>
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="tab in filterTabs"
            :key="tab.key"
            type="button"
            :class="[
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ring-1',
              activeFilter === tab.key
                ? 'bg-brand-500/20 text-brand-300 ring-brand-500/40'
                : 'bg-surface-950 text-slate-400 ring-slate-800 hover:text-white',
            ]"
            @click="activeFilter = tab.key"
          >
            <span>{{ tab.label }}</span>
            <span class="rounded-full bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-300">
              {{ tab.count }}
            </span>
          </button>
        </div>
      </template>

      <div v-if="allSessions.length === 0" class="py-4 text-center text-xs text-slate-400">
        <template v-if="isAdmin">
          No sessions yet. Click <strong class="text-slate-200">New Session</strong> above to schedule your first match and get a shareable WhatsApp invite link!
        </template>
        <template v-else>
          No open sessions right now. Check back soon or open a WhatsApp invite link from an Admin!
        </template>
      </div>

      <div v-else-if="visibleSessions.length === 0" class="py-4 text-center text-xs text-slate-400">
        <template v-if="activeFilter === 'upcoming'">
          No upcoming sessions right now. Switch to <strong class="text-slate-200">Past</strong><template v-if="isAdmin"> or click <strong class="text-slate-200">New Session</strong> above</template>.
        </template>
        <template v-else>
          No past sessions yet.
        </template>
      </div>

      <ul v-else class="divide-y divide-slate-800/80">
        <li
          v-for="s in visibleSessions"
          :key="s.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <NuxtLink
            :to="`/sessions/${s.id}`"
            class="group min-w-0 flex-1"
          >
            <p class="text-sm font-semibold text-white transition group-hover:text-brand-400">
              {{ s.title }}
            </p>
            <p class="mt-0.5 text-xs text-slate-400">
              {{ s.sessionDate }} • {{ s.startTime.slice(0, 5) }}–{{ s.endTime.slice(0, 5) }} • {{ s.venue }}
            </p>
          </NuxtLink>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="text-slate-300">
              <strong>{{ s.goingCount }}/{{ s.maxPlayers }}</strong>
              <template v-if="s.waitlistCount > 0"> (+{{ s.waitlistCount }} WL)</template>
            </span>
            <StatusBadge
              v-if="s.myRsvpStatus"
              :status="s.myRsvpStatus"
              :label="myRsvpLabel(s)"
            />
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
