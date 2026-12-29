<script setup lang="ts">
import {
  CalendarPlus,
  CheckCircle2,
  LayoutDashboard,
  MapPin,
  UserPlus,
  Users,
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
const { openRegister } = useLoginModal()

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

const landingHighlights = [
  {
    icon: Users,
    title: 'Fixed Slots & Auto Waitlist',
    description:
      'Cap every session to your exact court size. Waitlisted friends auto-promote in FIFO order the moment a spot opens.',
  },
  {
    icon: MapPin,
    title: 'Saved Courts & Quick Expansion',
    description:
      'Save club venues with hall numbers and Google Maps links—add another court on the fly whenever the waitlist grows.',
  },
  {
    icon: CheckCircle2,
    title: 'WhatsApp Invites & Payment Status',
    description:
      'Share one-tap WhatsApp invite links and track Paid or Pending status cleanly in a live Players Dashboard.',
  },
] as const
</script>

<template>
  <div class="space-y-6">
    <!-- Logged-out Hero Banner with custom badminton court artwork -->
    <section
      v-if="!isAuthenticated"
      class="relative overflow-hidden rounded-2xl border border-emerald-950/15 bg-[#041412] shadow-lg shadow-emerald-950/15 dark:border-slate-800/90 dark:shadow-black/35"
    >
      <img
        src="/images/hero-banner.svg"
        alt="Indoor badminton court with shuttlecock in flight over the net"
        class="pointer-events-none absolute inset-0 h-full w-full object-cover object-right select-none"
      >
      <div
        class="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#031110]/90 via-[#041715]/50 to-transparent sm:bg-gradient-to-r sm:from-[#031110]/85 sm:via-[#041715]/45 sm:to-transparent"
      />

      <div class="relative z-10 flex min-h-[300px] flex-col justify-between gap-6 p-6 sm:min-h-[340px] sm:p-8">
        <div class="max-w-lg">
          <span
            class="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-brand-300 ring-1 ring-inset ring-brand-400/35 backdrop-blur-xs"
          >
            🏸 Badminton Club Hub
          </span>
          <h1 class="mt-3.5 text-2xl font-bold tracking-tight text-white sm:text-4xl sm:leading-[1.12]">
            Organize badminton games without the group-chat chaos.
          </h1>
          <p class="mt-3 text-sm leading-relaxed text-emerald-50/80 sm:text-[15px]">
            Schedule club matches, manage courts and player limits with an automatic FIFO waitlist, and track Paid or Pending status in one place.
          </p>

          <div class="mt-6 flex flex-wrap items-center gap-3">
            <AppButton size="md" @click="openRegister()">
              <UserPlus class="h-4 w-4" />
              Create Account
            </AppButton>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-xs font-medium text-emerald-100/80">
          <span class="inline-flex items-center gap-1.5">
            <span class="h-1.5 w-1.5 rounded-full bg-brand-400" />
            Auto FIFO Waitlist
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-1.5 w-1.5 rounded-full bg-brand-400" />
            Multi-Court Expansion
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-1.5 w-1.5 rounded-full bg-brand-400" />
            WhatsApp &amp; Payment Tracking
          </span>
        </div>
      </div>
    </section>

    <!-- Logged-in Compact Hero Header -->
    <AppCard v-else class="court-hero-accent">
      <div class="relative flex flex-wrap items-start justify-between gap-4">
        <div class="max-w-xl">
          <span
            class="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-brand-500/15 dark:text-brand-400 dark:ring-brand-500/30"
          >
            🏸 Badminton Club Hub
          </span>
          <h1 class="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Organize badminton games without the group-chat chaos.
          </h1>
          <p class="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Schedule club matches, manage courts and player limits with an automatic FIFO waitlist, and track Paid or Pending status in one place.
          </p>
        </div>

        <div v-if="isAdmin" class="flex flex-wrap items-center gap-2">
          <NuxtLink to="/sessions/new">
            <AppButton size="sm">
              <CalendarPlus class="h-4 w-4" />
              New Session
            </AppButton>
          </NuxtLink>
        </div>
      </div>
    </AppCard>

    <div v-if="!isAuthenticated" class="grid gap-4 sm:grid-cols-3">
      <AppCard v-for="item in landingHighlights" :key="item.title">
        <div class="space-y-3">
          <span
            class="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-700 ring-1 ring-inset ring-emerald-500/25 dark:bg-brand-500/15 dark:text-brand-400 dark:ring-brand-500/30"
          >
            <component :is="item.icon" class="h-5 w-5" />
          </span>
          <div>
            <h2 class="text-sm font-semibold text-slate-900 dark:text-white">
              {{ item.title }}
            </h2>
            <p class="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {{ item.description }}
            </p>
          </div>
        </div>
      </AppCard>
    </div>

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
                ? 'bg-emerald-500/15 text-emerald-800 ring-emerald-600/30 dark:bg-brand-500/20 dark:text-brand-300 dark:ring-brand-500/40'
                : 'bg-slate-100/90 text-slate-600 ring-slate-200 hover:text-slate-900 dark:bg-surface-950 dark:text-slate-400 dark:ring-slate-800 dark:hover:text-white',
            ]"
            @click="activeFilter = tab.key"
          >
            <span>{{ tab.label }}</span>
            <span class="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] text-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
              {{ tab.count }}
            </span>
          </button>
        </div>
      </template>

      <div v-if="allSessions.length === 0" class="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
        <template v-if="isAdmin">
          No sessions yet. Click <strong class="text-slate-900 dark:text-slate-200">New Session</strong> above to schedule your first match and get a shareable WhatsApp invite link!
        </template>
        <template v-else>
          No open sessions right now. Check back soon or open a WhatsApp invite link from an Admin!
        </template>
      </div>

      <div v-else-if="visibleSessions.length === 0" class="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
        <template v-if="activeFilter === 'upcoming'">
          No upcoming sessions right now. Switch to <strong class="text-slate-900 dark:text-slate-200">Past</strong><template v-if="isAdmin"> or click <strong class="text-slate-900 dark:text-slate-200">New Session</strong> above</template>.
        </template>
        <template v-else>
          No past sessions yet.
        </template>
      </div>

      <ul v-else class="divide-y divide-slate-200/80 dark:divide-slate-800/80">
        <li
          v-for="s in visibleSessions"
          :key="s.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <NuxtLink
            :to="`/sessions/${s.id}`"
            class="group min-w-0 flex-1"
          >
            <p class="text-sm font-semibold text-slate-900 transition group-hover:text-emerald-700 dark:text-white dark:group-hover:text-brand-400">
              {{ s.title }}
            </p>
            <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {{ s.sessionDate }} • {{ s.startTime.slice(0, 5) }}–{{ s.endTime.slice(0, 5) }} • {{ s.venue }}
            </p>
          </NuxtLink>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="text-slate-700 dark:text-slate-300">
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
