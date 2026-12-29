<script setup lang="ts">
import type { PaymentStatus, RsvpStatus, SessionStatus } from '@racketpal/shared'
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  RefreshCw,
  Search,
  Users,
} from 'lucide-vue-next'
import { downloadXlsx, type ExcelRow } from '~/utils/excel'

interface DashboardParticipant {
  id: string
  userId: string | null
  displayName: string
  phone: string | null
  isGuest: boolean
  rsvpStatus: RsvpStatus
  waitlistPosition: number | null
  joinedAt: string
  paymentStatus: PaymentStatus
}

interface SessionDetailResponse {
  session: {
    id: string
    title: string
    sessionDate: string
    startTime: string
    endTime: string
    venue: string
    maxPlayers: number
    maxWaitlistPlayers: number | null
    status: SessionStatus
  }
  going: DashboardParticipant[]
  waitlist: DashboardParticipant[]
  isAdmin: boolean
  sessionSummary: {
    status: SessionStatus
    goingCount: number
    maxPlayers: number
    waitlistCount: number
  }
}

type FilterTab = 'all' | 'registered' | 'waitlist' | 'paid' | 'pending'

const route = useRoute()
const { request, extractApiError } = useApi()
const { isAuthenticated } = useAuth()
const { getGuestHeaders } = useGuestToken()

const sessionId = computed(() => String(route.params.id))
const activeFilter = ref<FilterTab>('all')
const searchQuery = ref('')
const updatingPaymentId = ref<string | null>(null)
const copiedSummary = ref(false)
const actionError = ref<string | null>(null)

const { data, pending, error, refresh } = await useAsyncData<SessionDetailResponse>(
  () => `session-dashboard-${sessionId.value}`,
  () =>
    request<SessionDetailResponse>(`/sessions/${sessionId.value}`, {
      headers: getGuestHeaders(sessionId.value),
    }),
  { watch: [isAuthenticated], server: false },
)

interface DisplayRow {
  participant: DashboardParticipant
  registrationType: 'registered' | 'waitlist'
  slotLabel: string
  isPaid: boolean
  isWaived: boolean
}

const allRows = computed<DisplayRow[]>(() => {
  if (!data.value) return []
  const registeredRows: DisplayRow[] = data.value.going.map((p, idx) => ({
    participant: p,
    registrationType: 'registered',
    slotLabel: `#${idx + 1}`,
    isPaid: p.paymentStatus === 'paid',
    isWaived: p.paymentStatus === 'waived',
  }))
  const waitlistRows: DisplayRow[] = data.value.waitlist.map((p, idx) => ({
    participant: p,
    registrationType: 'waitlist',
    slotLabel: `WL #${p.waitlistPosition ?? idx + 1}`,
    isPaid: p.paymentStatus === 'paid',
    isWaived: p.paymentStatus === 'waived',
  }))
  return [...registeredRows, ...waitlistRows]
})

const registeredRows = computed(() => allRows.value.filter((r) => r.registrationType === 'registered'))
const registeredCount = computed(() => data.value?.going.length ?? 0)
const waitlistCount = computed(() => data.value?.waitlist.length ?? 0)
const totalCount = computed(() => allRows.value.length)
const paidCount = computed(() => registeredRows.value.filter((r) => r.isPaid).length)
const pendingCount = computed(
  () => registeredRows.value.filter((r) => !r.isPaid && !r.isWaived).length,
)

function paymentLabel(row: DisplayRow): string {
  if (row.registrationType === 'waitlist') return 'Waitlist'
  if (row.isPaid) return 'Paid'
  if (row.isWaived) return 'Waived'
  if (row.participant.paymentStatus === 'refund_due') return 'Refund Due'
  return 'Pending'
}
const isFull = computed(() =>
  data.value ? registeredCount.value >= data.value.sessionSummary.maxPlayers : false,
)

const filterTabs = computed<Array<{ key: FilterTab; label: string; count: number }>>(() => [
  { key: 'all', label: 'All Players', count: totalCount.value },
  { key: 'registered', label: 'Registered', count: registeredCount.value },
  { key: 'waitlist', label: 'Waiting List', count: waitlistCount.value },
  { key: 'paid', label: 'Paid', count: paidCount.value },
  { key: 'pending', label: 'Pending', count: pendingCount.value },
])

const filteredRows = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return allRows.value.filter((row) => {
    if (activeFilter.value === 'registered' && row.registrationType !== 'registered') return false
    if (activeFilter.value === 'waitlist' && row.registrationType !== 'waitlist') return false
    if (activeFilter.value === 'paid' && (row.registrationType !== 'registered' || !row.isPaid)) return false
    if (
      activeFilter.value === 'pending' &&
      (row.registrationType !== 'registered' || row.isPaid || row.isWaived)
    ) {
      return false
    }
    if (q && !row.participant.displayName.toLowerCase().includes(q)) return false
    return true
  })
})

async function handleSetPaymentStatus(
  participant: DashboardParticipant,
  nextStatus: 'paid' | 'pending',
) {
  const isCurrentlyPaid = participant.paymentStatus === 'paid'
  if ((nextStatus === 'paid' && isCurrentlyPaid) || (nextStatus === 'pending' && !isCurrentlyPaid)) {
    return
  }

  updatingPaymentId.value = participant.id
  actionError.value = null
  try {
    await request(`/sessions/${sessionId.value}/participants/${participant.id}/payment-status`, {
      method: 'PATCH',
      body: { paymentStatus: nextStatus },
    })
    participant.paymentStatus = nextStatus === 'paid' ? 'paid' : 'unpaid'
  } catch (err) {
    actionError.value = extractApiError(err, 'Could not update payment status')
  } finally {
    updatingPaymentId.value = null
  }
}

async function copyDashboardSummary() {
  if (!data.value || !import.meta.client) return
  const s = data.value.session
  const waitlistCapLabel =
    data.value.session.maxWaitlistPlayers != null
      ? `${waitlistCount.value}/${data.value.session.maxWaitlistPlayers}`
      : `${waitlistCount.value}`
  const lines = [
    `🏸 ${s.title} (${s.sessionDate} • ${s.startTime.slice(0, 5)}–${s.endTime.slice(0, 5)})`,
    `Registered: ${registeredCount.value}/${data.value.sessionSummary.maxPlayers} | Waiting List: ${waitlistCapLabel} | Paid: ${paidCount.value} | Pending: ${pendingCount.value}`,
    '',
    'Registered Players:',
    ...(data.value.going.length > 0
      ? data.value.going.map(
          (p, i) =>
            `${i + 1}. ${p.displayName} — ${p.paymentStatus === 'paid' ? 'Paid' : p.paymentStatus === 'waived' ? 'Waived' : 'Pending'}`,
        )
      : ['(None)']),
  ]

  if (data.value.waitlist.length > 0) {
    lines.push(
      '',
      'Waiting List:',
      ...data.value.waitlist.map(
        (p, i) => `WL #${p.waitlistPosition ?? i + 1}. ${p.displayName}`,
      ),
    )
  }

  await navigator.clipboard.writeText(lines.join('\n'))
  copiedSummary.value = true
  setTimeout(() => {
    copiedSummary.value = false
  }, 2000)
}

function downloadExcel() {
  if (!data.value) return
  const s = data.value.session
  const waitlistCapLabel =
    s.maxWaitlistPlayers != null
      ? `${waitlistCount.value} / ${s.maxWaitlistPlayers}`
      : `${waitlistCount.value}`

  const rows: ExcelRow[] = [
    [{ value: 'Session', style: 'bold' }, s.title],
    [{ value: 'Date', style: 'bold' }, s.sessionDate],
    [{ value: 'Time', style: 'bold' }, `${s.startTime.slice(0, 5)} – ${s.endTime.slice(0, 5)}`],
    [{ value: 'Venue', style: 'bold' }, s.venue],
    [
      { value: '#ofPlayers', style: 'bold' },
      `${registeredCount.value} / ${data.value.sessionSummary.maxPlayers}`,
    ],
    [{ value: '#ofwaitlist', style: 'bold' }, waitlistCapLabel],
    [{ value: 'Paid', style: 'bold' }, paidCount.value],
    [{ value: 'Pending', style: 'bold' }, pendingCount.value],
    [],
    [
      { value: 'Slot', style: 'header' },
      { value: 'Player Name', style: 'header' },
      { value: 'Account Type', style: 'header' },
      { value: 'Phone', style: 'header' },
      { value: 'List Status', style: 'header' },
      { value: 'Payment Status', style: 'header' },
      { value: 'Joined At', style: 'header' },
    ],
    ...allRows.value.map((row): ExcelRow => {
      const p = row.participant
      const listStatus =
        row.registrationType === 'registered'
          ? 'Registered'
          : `Waiting List #${p.waitlistPosition ?? ''}`
      const joinedLabel = p.joinedAt
        ? new Date(p.joinedAt).toLocaleString([], {
            year: 'numeric',
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          })
        : ''

      return [
        row.slotLabel,
        p.displayName,
        p.isGuest ? 'Guest' : 'Member',
        p.phone ?? '',
        listStatus,
        row.registrationType === 'waitlist'
          ? '—'
          : row.isPaid
            ? { value: 'Paid', style: 'paid' }
            : row.isWaived
              ? 'Waived'
              : { value: 'Pending', style: 'pending' },
        joinedLabel,
      ]
    }),
  ]

  const slug = s.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const filename = `${slug || 'session'}-${s.sessionDate}-dashboard.xlsx`

  downloadXlsx(filename, [{ name: 'Players Dashboard', rows }])
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <NuxtLink
        :to="`/sessions/${sessionId}`"
        class="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft class="h-4 w-4" />
        Back to Session
      </NuxtLink>

      <div v-if="data" class="flex flex-wrap items-center gap-2">
        <AppButton variant="primary" size="sm" @click="downloadExcel">
          <Download class="h-3.5 w-3.5" />
          Download Excel
        </AppButton>
        <AppButton variant="secondary" size="sm" @click="copyDashboardSummary">
          <Check v-if="copiedSummary" class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
          <Copy v-else class="h-3.5 w-3.5" />
          {{ copiedSummary ? 'Copied List!' : 'Copy Summary' }}
        </AppButton>
        <AppButton variant="ghost" size="sm" :loading="pending" @click="() => refresh()">
          <RefreshCw class="h-3.5 w-3.5" />
          Refresh
        </AppButton>
      </div>
    </div>

    <div v-if="pending && !data" class="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white/60 dark:border-slate-800 dark:bg-surface-900/50" />

    <AppCard v-else-if="error || !data" title="Dashboard Unavailable">
      <p class="text-sm text-slate-600 dark:text-slate-400">
        {{ extractApiError(error, 'Could not load this session dashboard.') }}
      </p>
      <template #footer>
        <div class="flex items-center gap-2">
          <NuxtLink to="/">
            <AppButton variant="secondary" size="sm">
              Back to Home
            </AppButton>
          </NuxtLink>
          <AppButton size="sm" @click="() => refresh()">
            Try Again
          </AppButton>
        </div>
      </template>
    </AppCard>

    <template v-else-if="data">
      <!-- Session Header -->
      <AppCard class="court-hero-accent">
        <div class="relative flex flex-wrap items-start justify-between gap-4">
          <div class="space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-2xl font-bold text-slate-900 dark:text-white">
                {{ data.session.title }} — Players Dashboard
              </h1>
              <StatusBadge :status="data.sessionSummary.status" />
            </div>

            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span class="inline-flex items-center gap-1.5">
                <Calendar class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
                {{ data.session.sessionDate }}
              </span>
              <span class="inline-flex items-center gap-1.5">
                <Clock class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
                {{ data.session.startTime.slice(0, 5) }} – {{ data.session.endTime.slice(0, 5) }}
              </span>
              <span class="inline-flex items-center gap-1.5">
                <Users class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
                <strong>{{ registeredCount }} / {{ data.sessionSummary.maxPlayers }}</strong>
                registered
                <template v-if="waitlistCount > 0">
                  • <strong>{{ waitlistCount }}</strong> on waiting list
                </template>
              </span>
            </div>
          </div>

          <span
            v-if="isFull"
            class="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/25 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
          >
            All Slots Filled
          </span>
        </div>
      </AppCard>

      <!-- Summary Stat Cards -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-2xl border border-emerald-950/10 bg-white/88 p-4 shadow-xs backdrop-blur-md dark:border-slate-800/90 dark:bg-surface-900/75 dark:shadow-none">
          <p class="text-xs font-medium text-slate-500 dark:text-slate-400">
            Registered
          </p>
          <p class="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {{ registeredCount }}
            <span class="text-sm font-normal text-slate-500 dark:text-slate-400">/ {{ data.sessionSummary.maxPlayers }}</span>
          </p>
        </div>

        <div class="rounded-2xl border border-emerald-950/10 bg-white/88 p-4 shadow-xs backdrop-blur-md dark:border-slate-800/90 dark:bg-surface-900/75 dark:shadow-none">
          <p class="text-xs font-medium text-slate-500 dark:text-slate-400">
            Waiting List
          </p>
          <p class="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-300">
            {{ waitlistCount }}
            <span
              v-if="data.session.maxWaitlistPlayers != null"
              class="text-sm font-normal text-slate-500 dark:text-slate-400"
            >
              / {{ data.session.maxWaitlistPlayers }}
            </span>
          </p>
        </div>

        <div class="rounded-2xl border border-emerald-950/10 bg-white/88 p-4 shadow-xs backdrop-blur-md dark:border-slate-800/90 dark:bg-surface-900/75 dark:shadow-none">
          <p class="text-xs font-medium text-slate-500 dark:text-slate-400">
            Paid
          </p>
          <p class="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
            {{ paidCount }}
          </p>
        </div>

        <div class="rounded-2xl border border-emerald-950/10 bg-white/88 p-4 shadow-xs backdrop-blur-md dark:border-slate-800/90 dark:bg-surface-900/75 dark:shadow-none">
          <p class="text-xs font-medium text-slate-500 dark:text-slate-400">
            Pending
          </p>
          <p class="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-300">
            {{ pendingCount }}
          </p>
        </div>
      </div>

      <div
        v-if="actionError"
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
      >
        {{ actionError }}
      </div>

      <!-- Dynamic #ofPlayers & #ofwaitlist Controls -->
      <SessionsCapacityControls
        v-if="data.isAdmin"
        :session-id="data.session.id"
        :max-players="data.sessionSummary.maxPlayers"
        :going-count="registeredCount"
        :max-waitlist-players="data.session.maxWaitlistPlayers"
        @updated="() => refresh()"
      />

      <!-- Players Dashboard Table -->
      <AppCard
        title="Registered & Waiting List Players"
        :subtitle="data.isAdmin ? 'Click Paid or Pending against any player to update their payment status.' : 'Live registration and payment status for this session.'"
      >
        <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="tab in filterTabs"
              :key="tab.key"
              type="button"
              :class="[
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ring-1',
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

          <div class="relative w-full sm:w-56">
            <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Search player..."
              class="min-h-9 w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-slate-800 dark:bg-surface-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-brand-500"
            >
          </div>
        </div>

        <div v-if="filteredRows.length === 0" class="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No players match this filter yet.
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th class="pb-3 pr-3">
                  Slot
                </th>
                <th class="pb-3 pr-3">
                  Player
                </th>
                <th class="pb-3 pr-3">
                  List Status
                </th>
                <th class="pb-3 text-right">
                  Payment Status
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              <tr
                v-for="row in filteredRows"
                :key="row.participant.id"
                class="transition hover:bg-slate-100/70 dark:hover:bg-surface-950/40"
              >
                <td class="whitespace-nowrap py-3 pr-3">
                  <span
                    :class="[
                      'inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-semibold',
                      row.registrationType === 'waitlist'
                        ? 'bg-amber-500/15 text-amber-800 ring-1 ring-amber-500/30 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:ring-transparent',
                    ]"
                  >
                    {{ row.slotLabel }}
                  </span>
                </td>

                <td class="py-3 pr-3">
                  <p class="font-semibold text-slate-900 dark:text-white">
                    {{ row.participant.displayName }}
                    <span
                      v-if="row.participant.isGuest"
                      class="ml-1 text-[11px] font-normal text-slate-500 dark:text-slate-400"
                    >
                      (Guest)
                    </span>
                  </p>
                  <p v-if="row.participant.phone" class="text-[11px] text-slate-500 dark:text-slate-400">
                    {{ row.participant.phone }}
                  </p>
                </td>

                <td class="whitespace-nowrap py-3 pr-3">
                  <StatusBadge
                    v-if="row.registrationType === 'registered'"
                    status="going"
                    label="Registered"
                  />
                  <StatusBadge
                    v-else
                    status="waitlist"
                    :label="`Waiting List #${row.participant.waitlistPosition ?? ''}`"
                  />
                </td>

                <td class="whitespace-nowrap py-3 text-right">
                  <span
                    v-if="row.registrationType === 'waitlist'"
                    class="text-xs text-slate-400 dark:text-slate-500"
                  >
                    —
                  </span>
                  <StatusBadge
                    v-else-if="row.isWaived || row.participant.paymentStatus === 'refund_due'"
                    :status="row.participant.paymentStatus"
                    :label="paymentLabel(row)"
                  />
                  <div
                    v-else-if="data.isAdmin"
                    class="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 text-xs font-medium dark:border-slate-800 dark:bg-surface-950"
                    role="group"
                    :aria-label="`Payment status for ${row.participant.displayName}`"
                  >
                    <button
                      type="button"
                      :disabled="updatingPaymentId === row.participant.id"
                      :class="[
                        'rounded-md px-2.5 py-1 transition disabled:opacity-50',
                        row.isPaid
                          ? 'bg-emerald-500/15 text-emerald-700 ring-1 ring-inset ring-emerald-500/35 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-500/40'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                      ]"
                      @click="handleSetPaymentStatus(row.participant, 'paid')"
                    >
                      Paid
                    </button>
                    <button
                      type="button"
                      :disabled="updatingPaymentId === row.participant.id"
                      :class="[
                        'rounded-md px-2.5 py-1 transition disabled:opacity-50',
                        !row.isPaid
                          ? 'bg-amber-500/15 text-amber-800 ring-1 ring-inset ring-amber-500/35 dark:bg-amber-500/20 dark:text-amber-300 dark:ring-amber-500/40'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                      ]"
                      @click="handleSetPaymentStatus(row.participant, 'pending')"
                    >
                      Pending
                    </button>
                  </div>
                  <StatusBadge
                    v-else
                    :status="row.isPaid ? 'paid' : 'pending_approval'"
                    :label="row.isPaid ? 'Paid' : 'Pending'"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppCard>
    </template>
  </div>
</template>
