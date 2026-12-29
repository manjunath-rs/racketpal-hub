<script setup lang="ts">
import {
  buildWhatsAppUrl,
  formatSessionInviteMessage,
  type PaymentStatus,
  type PricingMode,
  type RsvpStatus,
  type SessionStatus,
} from '@racketpal/shared'
import {
  Calendar,
  Check,
  Clock,
  Copy,
  LayoutDashboard,
  Lock,
  MapPin,
  MessageCircle,
  Pencil,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-vue-next'
import type { SessionBookedCourt } from '~/components/courts/SessionCourtsList.vue'
import type { WaitlistParticipant } from '~/components/sessions/WaitlistPanel.vue'

interface SessionParticipantItem {
  id: string
  userId: string | null
  displayName: string
  isGuest: boolean
  rsvpStatus: RsvpStatus
  waitlistPosition: number | null
  joinedAt: string
  customAmountMinor: number | null
  adjustmentMinor: number
  adjustmentReason: string | null
  computedAmountDueMinor: number
  paymentStatus: PaymentStatus
}

interface SessionDetailResponse {
  session: {
    id: string
    groupId: string | null
    title: string
    sessionDate: string
    startTime: string
    endTime: string
    venue: string
    courtDetails: string | null
    notes: string | null
    maxPlayers: number
    maxWaitlistPlayers: number | null
    inviteToken: string
    pricingMode: PricingMode
    baseFeeMinor: number
    totalCourtCostMinor: number
    shuttleCostMinor: number
    currency: string
    paymentUpi: string | null
    paymentInstructions: string | null
    status: SessionStatus
  }
  creator: { id: string; name: string; phone: string | null }
  courts: SessionBookedCourt[]
  going: SessionParticipantItem[]
  waitlist: WaitlistParticipant[]
  maybe: SessionParticipantItem[]
  declined: SessionParticipantItem[]
  myParticipant: SessionParticipantItem | null
  isAdmin: boolean
  paymentSummary: {
    collectedMinor: number
    pendingMinor: number
    unpaidMinor: number
    paidCount: number
    pendingCount: number
    unpaidCount: number
  }
  sessionSummary: {
    status: SessionStatus
    goingCount: number
    maxPlayers: number
    waitlistCount: number
    totalCourtCostMinor: number
  }
}

const route = useRoute()
const config = useRuntimeConfig()
const { request, extractApiError } = useApi()
const { isAuthenticated } = useAuth()
const { getGuestHeaders } = useGuestToken()

const sessionId = computed(() => String(route.params.id))
const addCourtOpen = ref(false)
const addGuestOpen = ref(false)
const guestName = ref('')
const guestPhone = ref('')
const addingGuest = ref(false)
const addGuestError = ref<string | null>(null)
const editDetailsOpen = ref(false)
const editSaving = ref(false)
const editError = ref<string | null>(null)
const editTitle = ref('')
const editDate = ref('')
const editStartTime = ref('')
const editEndTime = ref('')
const editVenue = ref('')
const editNotes = ref('')
const confirmingCancel = ref(false)
const copied = ref(false)
const promotingId = ref<string | null>(null)
const removingCourtId = ref<string | null>(null)
const updatingPaymentId = ref<string | null>(null)
const actionError = ref<string | null>(null)

const { data, pending, error, refresh } = await useAsyncData<SessionDetailResponse>(
  () => `session-detail-${sessionId.value}`,
  () =>
    request<SessionDetailResponse>(`/sessions/${sessionId.value}`, {
      headers: getGuestHeaders(sessionId.value),
    }),
  { watch: [isAuthenticated], server: false },
)

const paidCount = computed(
  () => data.value?.going.filter((p) => p.paymentStatus === 'paid').length ?? 0,
)
const pendingCount = computed(
  () =>
    data.value?.going.filter(
      (p) => p.paymentStatus !== 'paid' && p.paymentStatus !== 'waived',
    ).length ?? 0,
)

function paymentBadgeProps(status: PaymentStatus): { status: PaymentStatus; label?: string } {
  if (status === 'paid') return { status: 'paid', label: 'Paid' }
  if (status === 'waived') return { status: 'waived', label: 'Waived' }
  if (status === 'refund_due') return { status: 'refund_due', label: 'Refund Due' }
  return { status: 'pending_approval', label: 'Pending' }
}
const allPlayersRegistered = computed(() =>
  data.value
    ? data.value.sessionSummary.goingCount >= data.value.sessionSummary.maxPlayers
    : false,
)

const inviteUrl = computed(() => {
  const token = data.value?.session.inviteToken
  return token ? `${config.public.appUrl}/invite/${token}` : ''
})

const whatsAppInviteHref = computed(() => {
  if (!data.value) return '#'
  const s = data.value.session
  const courtsSummary = data.value.courts
    .map((c) => c.courtNumber || c.courtName)
    .filter(Boolean)
    .join(' & ')
  const mapsUrl = data.value.courts.find((c) => c.mapsUrl)?.mapsUrl ?? null

  const msg = formatSessionInviteMessage({
    title: s.title,
    dateLabel: s.sessionDate,
    timeLabel: `${s.startTime.slice(0, 5)} – ${s.endTime.slice(0, 5)}`,
    venue: s.venue,
    courtsSummary: courtsSummary || s.courtDetails || undefined,
    mapsUrl,
    goingCount: data.value.sessionSummary.goingCount,
    maxPlayers: data.value.sessionSummary.maxPlayers,
    inviteUrl: inviteUrl.value,
  })
  return buildWhatsAppUrl(msg)
})

async function copyInvite() {
  if (!inviteUrl.value || !import.meta.client) return
  await navigator.clipboard.writeText(inviteUrl.value)
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

async function handlePromote(item: WaitlistParticipant) {
  promotingId.value = item.id
  actionError.value = null
  try {
    await request(`/sessions/${sessionId.value}/waitlist/${item.id}/promote`, {
      method: 'POST',
      body: { expandIfFull: true },
    })
    await refresh()
  } catch (err) {
    actionError.value = extractApiError(err, 'Could not promote waitlisted player')
  } finally {
    promotingId.value = null
  }
}

async function handleSetPaymentStatus(
  player: SessionParticipantItem,
  nextStatus: 'paid' | 'pending',
) {
  const isCurrentlyPaid = player.paymentStatus === 'paid'
  if ((nextStatus === 'paid' && isCurrentlyPaid) || (nextStatus === 'pending' && !isCurrentlyPaid)) {
    return
  }

  updatingPaymentId.value = player.id
  actionError.value = null
  try {
    await request(`/sessions/${sessionId.value}/participants/${player.id}/payment-status`, {
      method: 'PATCH',
      body: { paymentStatus: nextStatus },
    })
    player.paymentStatus = nextStatus === 'paid' ? 'paid' : 'unpaid'
  } catch (err) {
    actionError.value = extractApiError(err, 'Could not update player status')
  } finally {
    updatingPaymentId.value = null
  }
}

async function handleRemoveParticipant(participantId: string) {
  actionError.value = null
  try {
    await request(`/sessions/${sessionId.value}/participants/${participantId}`, {
      method: 'DELETE',
    })
    await refresh()
  } catch (err) {
    actionError.value = extractApiError(err, 'Could not remove player')
  }
}

async function handleRemoveCourt(court: SessionBookedCourt, reduceMaxPlayers: boolean) {
  removingCourtId.value = court.id
  actionError.value = null
  try {
    await request(
      `/sessions/${sessionId.value}/courts/${court.id}?reduceMaxPlayers=${reduceMaxPlayers}`,
      { method: 'DELETE' },
    )
    await refresh()
  } catch (err) {
    actionError.value = extractApiError(err, 'Could not remove court')
  } finally {
    removingCourtId.value = null
  }
}

async function setSessionStatus(status: SessionStatus) {
  actionError.value = null
  confirmingCancel.value = false
  try {
    await request(`/sessions/${sessionId.value}`, {
      method: 'PATCH',
      body: { status },
    })
    await refresh()
  } catch (err) {
    actionError.value = extractApiError(err, 'Could not update session status')
  }
}

function openAddGuest() {
  guestName.value = ''
  guestPhone.value = ''
  addGuestError.value = null
  addGuestOpen.value = true
}

async function handleAddGuest() {
  addGuestError.value = null
  if (!guestName.value.trim()) {
    addGuestError.value = 'Please enter the guest name.'
    return
  }
  addingGuest.value = true
  try {
    await request(`/sessions/${sessionId.value}/guests`, {
      method: 'POST',
      body: {
        guestName: guestName.value.trim(),
        guestPhone: guestPhone.value.trim() || undefined,
      },
    })
    addGuestOpen.value = false
    await refresh()
  } catch (err) {
    addGuestError.value = extractApiError(err, 'Could not add guest')
  } finally {
    addingGuest.value = false
  }
}

function openEditDetails() {
  if (!data.value) return
  const s = data.value.session
  editTitle.value = s.title
  editDate.value = s.sessionDate
  editStartTime.value = s.startTime.slice(0, 5)
  editEndTime.value = s.endTime.slice(0, 5)
  editVenue.value = s.venue
  editNotes.value = s.notes ?? ''
  editError.value = null
  editDetailsOpen.value = true
}

async function handleSaveDetails() {
  editError.value = null
  if (editEndTime.value <= editStartTime.value) {
    editError.value = 'End time must be after start time.'
    return
  }
  editSaving.value = true
  try {
    await request(`/sessions/${sessionId.value}`, {
      method: 'PATCH',
      body: {
        title: editTitle.value.trim(),
        sessionDate: editDate.value,
        startTime: editStartTime.value,
        endTime: editEndTime.value,
        venue: editVenue.value.trim(),
        notes: editNotes.value.trim() || null,
      },
    })
    editDetailsOpen.value = false
    await refresh()
  } catch (err) {
    editError.value = extractApiError(err, 'Could not update session details')
  } finally {
    editSaving.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div v-if="pending && !data" class="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white/60 dark:border-slate-800 dark:bg-surface-900/50" />

    <AppCard v-else-if="error || !data" title="Session Unavailable">
      <p class="text-sm text-slate-600 dark:text-slate-400">
        {{ extractApiError(error, 'This session could not be loaded or no longer exists.') }}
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
      <!-- Header & Share Bar -->
      <AppCard class="court-hero-accent">
        <div class="relative flex flex-wrap items-start justify-between gap-4">
          <div class="space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-2xl font-bold text-slate-900 dark:text-white">
                {{ data.session.title }}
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
                <MapPin class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
                {{ data.session.venue }}
              </span>
              <span class="inline-flex items-center gap-1.5">
                <Users class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
                <strong>{{ data.sessionSummary.goingCount }} / {{ data.sessionSummary.maxPlayers }}</strong>
                confirmed
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <NuxtLink :to="`/sessions/${sessionId}/dashboard`">
              <AppButton variant="primary" size="sm">
                <LayoutDashboard class="h-4 w-4" />
                Players Dashboard
              </AppButton>
            </NuxtLink>
            <AppButton variant="secondary" size="sm" @click="copyInvite">
              <Check v-if="copied" class="h-4 w-4 text-emerald-600 dark:text-brand-400" />
              <Copy v-else class="h-4 w-4" />
              {{ copied ? 'Copied!' : 'Copy Invite' }}
            </AppButton>
            <a :href="whatsAppInviteHref" target="_blank" rel="noopener noreferrer">
              <AppButton variant="whatsapp" size="sm">
                <MessageCircle class="h-4 w-4" />
                Share Invite
              </AppButton>
            </a>
          </div>
        </div>

        <template v-if="data.isAdmin" #footer>
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="text-slate-500 dark:text-slate-400">
              Payment Status:
              <strong class="text-emerald-700 dark:text-emerald-300">{{ paidCount }} Paid</strong>
              •
              <strong class="text-amber-700 dark:text-amber-300">{{ pendingCount }} Pending</strong>
            </span>

            <div class="flex flex-wrap items-center gap-2">
              <AppButton
                variant="secondary"
                size="sm"
                @click="openEditDetails"
              >
                <Pencil class="h-3.5 w-3.5" />
                Edit Details
              </AppButton>
              <AppButton
                v-if="data.session.status === 'open' || data.session.status === 'full'"
                variant="secondary"
                size="sm"
                @click="setSessionStatus('locked')"
              >
                <Lock class="h-3.5 w-3.5" />
                Lock Roster
              </AppButton>
              <AppButton
                v-else-if="data.session.status === 'locked'"
                variant="secondary"
                size="sm"
                @click="setSessionStatus('open')"
              >
                <Unlock class="h-3.5 w-3.5" />
                Reopen
              </AppButton>
              <AppButton
                v-if="data.session.status !== 'cancelled'"
                variant="ghost"
                size="sm"
                @click="confirmingCancel = true"
              >
                <XCircle class="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" />
                <span class="text-rose-600 dark:text-rose-300">Cancel</span>
              </AppButton>
            </div>
          </div>

          <div
            v-if="confirmingCancel"
            class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200"
          >
            <span>Cancel this session? Paid players will be marked <strong>Refund Due</strong> and notified.</span>
            <div class="flex items-center gap-2">
              <AppButton variant="danger" size="sm" @click="setSessionStatus('cancelled')">
                Confirm Cancel
              </AppButton>
              <AppButton variant="ghost" size="sm" @click="confirmingCancel = false">
                Keep Session
              </AppButton>
            </div>
          </div>
        </template>
      </AppCard>

      <div
        v-if="allPlayersRegistered"
        class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3.5"
      >
        <div class="text-xs text-emerald-900 dark:text-emerald-200">
          <p class="font-semibold text-emerald-950 dark:text-white">
            All {{ data.sessionSummary.maxPlayers }} players are registered!
          </p>
          <p class="mt-0.5 text-emerald-800/80 dark:text-emerald-200/80">
            View registered &amp; waiting list players with payment status in one place.
          </p>
        </div>
        <NuxtLink :to="`/sessions/${sessionId}/dashboard`">
          <AppButton size="sm">
            <LayoutDashboard class="h-4 w-4" />
            Open Players Dashboard
          </AppButton>
        </NuxtLink>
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
        :going-count="data.sessionSummary.goingCount"
        :max-waitlist-players="data.session.maxWaitlistPlayers"
        @updated="() => refresh()"
      />

      <!-- RSVP Bar -->
      <SessionsRsvpBar
        :session-id="data.session.id"
        :session-status="data.sessionSummary.status"
        :going-count="data.sessionSummary.goingCount"
        :max-players="data.sessionSummary.maxPlayers"
        :waitlist-count="data.sessionSummary.waitlistCount"
        :max-waitlist-players="data.session.maxWaitlistPlayers"
        :current-rsvp="data.myParticipant?.rsvpStatus"
        :current-waitlist-position="data.myParticipant?.waitlistPosition"
        @updated="() => refresh()"
      />

      <!-- Booked Courts & "+ Add Court" -->
      <CourtsSessionCourtsList
        :courts="data.courts"
        :currency="data.session.currency"
        :is-admin="data.isAdmin"
        :removing-id="removingCourtId"
        @add-court="addCourtOpen = true"
        @remove-court="handleRemoveCourt"
      />

      <!-- Confirmed Players Roster -->
      <AppCard
        :title="`Confirmed Players (${data.going.length} / ${data.sessionSummary.maxPlayers})`"
        :subtitle="data.going.length > 0 ? `${paidCount} Paid • ${pendingCount} Pending` : undefined"
      >
        <template
          v-if="
            data.isAdmin &&
            data.sessionSummary.status !== 'locked' &&
            data.sessionSummary.status !== 'completed' &&
            data.sessionSummary.status !== 'cancelled'
          "
          #actions
        >
          <AppButton variant="secondary" size="sm" @click="openAddGuest">
            <UserPlus class="h-3.5 w-3.5" />
            Add Guest
          </AppButton>
        </template>

        <div v-if="data.going.length === 0" class="py-4 text-center text-xs text-slate-500">
          No confirmed players yet. Share the invite link to fill spots!
        </div>
        <ul v-else class="divide-y divide-slate-200/80 dark:divide-slate-800/80">
          <li
            v-for="(player, idx) in data.going"
            :key="player.id"
            class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
          >
            <div class="flex items-center gap-3">
              <span class="text-xs font-mono text-slate-400 dark:text-slate-500">{{ idx + 1 }}.</span>
              <div>
                <p class="text-sm font-semibold text-slate-900 dark:text-white">
                  {{ player.displayName }}
                  <span v-if="player.isGuest" class="ml-1 text-[11px] font-normal text-slate-500 dark:text-slate-400">(Guest)</span>
                </p>
              </div>
            </div>

            <div class="flex items-center gap-2.5">
              <StatusBadge
                v-if="player.paymentStatus === 'waived' || player.paymentStatus === 'refund_due'"
                v-bind="paymentBadgeProps(player.paymentStatus)"
              />
              <div
                v-else-if="data.isAdmin"
                class="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 text-xs font-medium dark:border-slate-800 dark:bg-surface-950"
                role="group"
                :aria-label="`Payment status for ${player.displayName}`"
              >
                <button
                  type="button"
                  :disabled="updatingPaymentId === player.id"
                  :class="[
                    'rounded-md px-2.5 py-1 transition disabled:opacity-50',
                    player.paymentStatus === 'paid'
                      ? 'bg-emerald-500/15 text-emerald-700 ring-1 ring-inset ring-emerald-500/35 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-500/40'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                  ]"
                  @click="handleSetPaymentStatus(player, 'paid')"
                >
                  Paid
                </button>
                <button
                  type="button"
                  :disabled="updatingPaymentId === player.id"
                  :class="[
                    'rounded-md px-2.5 py-1 transition disabled:opacity-50',
                    player.paymentStatus !== 'paid'
                      ? 'bg-amber-500/15 text-amber-800 ring-1 ring-inset ring-amber-500/35 dark:bg-amber-500/20 dark:text-amber-300 dark:ring-amber-500/40'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                  ]"
                  @click="handleSetPaymentStatus(player, 'pending')"
                >
                  Pending
                </button>
              </div>
              <StatusBadge
                v-else
                v-bind="paymentBadgeProps(player.paymentStatus)"
              />
              <AppButton
                v-if="data.isAdmin"
                variant="ghost"
                size="sm"
                @click="handleRemoveParticipant(player.id)"
              >
                <Trash2 class="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" />
              </AppButton>
            </div>
          </li>
        </ul>
      </AppCard>

      <!-- Waitlist Queue -->
      <SessionsWaitlistPanel
        :waitlist="data.waitlist"
        :max-waitlist-players="data.session.maxWaitlistPlayers"
        :is-admin="data.isAdmin"
        :promoting-id="promotingId"
        @promote="handlePromote"
        @add-court="addCourtOpen = true"
      />

      <!-- Dynamic + Add Court Drawer -->
      <CourtsAddSessionCourtDrawer
        v-if="data.isAdmin"
        v-model="addCourtOpen"
        :session-id="data.session.id"
        :default-start-time="data.session.startTime"
        :default-end-time="data.session.endTime"
        :current-max-players="data.sessionSummary.maxPlayers"
        :waitlist="data.waitlist"
        @added="() => refresh()"
      />

      <!-- Add One-Off Guest Modal (Admin Only) -->
      <AppModal
        v-if="data.isAdmin"
        v-model="addGuestOpen"
        title="Add One-Off Guest"
        subtitle="Manually add a visiting guest player to this session without creating an account."
      >
        <form id="add-guest-form" class="space-y-4" @submit.prevent="handleAddGuest">
          <div
            v-if="addGuestError"
            class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
          >
            {{ addGuestError }}
          </div>

          <p
            v-if="data.sessionSummary.goingCount >= data.sessionSummary.maxPlayers"
            class="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200"
          >
            Session is currently full ({{ data.sessionSummary.goingCount }}/{{ data.sessionSummary.maxPlayers }}). This guest will be added to the FIFO waitlist.
          </p>

          <AppInput
            id="admin-guest-name"
            v-model="guestName"
            label="Guest Name"
            placeholder="Deepak (Guest)"
            required
          />

          <AppInput
            id="admin-guest-phone"
            v-model="guestPhone"
            label="Phone / WhatsApp (optional)"
            type="tel"
            placeholder="+91 98765 43210"
          />
        </form>

        <template #footer>
          <div class="flex items-center justify-end gap-2">
            <AppButton variant="ghost" @click="addGuestOpen = false">
              Cancel
            </AppButton>
            <AppButton type="submit" form="add-guest-form" :loading="addingGuest">
              <UserPlus class="h-4 w-4" />
              Add Guest
            </AppButton>
          </div>
        </template>
      </AppModal>

      <!-- Edit Session Details Modal -->
      <AppModal
        v-if="data.isAdmin"
        v-model="editDetailsOpen"
        title="Edit Session Details"
        subtitle="Update the match title, date, time window, venue, or notes."
      >
        <form id="edit-session-details-form" class="space-y-4" @submit.prevent="handleSaveDetails">
          <div
            v-if="editError"
            class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
          >
            {{ editError }}
          </div>

          <AppInput
            id="edit-sess-title"
            v-model="editTitle"
            label="Session Title"
            required
          />

          <div class="grid gap-3 sm:grid-cols-3">
            <AppInput
              id="edit-sess-date"
              v-model="editDate"
              label="Date"
              type="date"
              required
            />
            <AppInput
              id="edit-sess-start"
              v-model="editStartTime"
              label="Start Time"
              type="time"
              required
            />
            <AppInput
              id="edit-sess-end"
              v-model="editEndTime"
              label="End Time"
              type="time"
              required
            />
          </div>

          <AppInput
            id="edit-sess-venue"
            v-model="editVenue"
            label="Venue / Location"
            required
          />

          <AppInput
            id="edit-sess-notes"
            v-model="editNotes"
            label="Session Notes (optional)"
            placeholder="Bring non-marking shoes and water!"
          />
        </form>

        <template #footer>
          <div class="flex items-center justify-end gap-2">
            <AppButton variant="ghost" @click="editDetailsOpen = false">
              Cancel
            </AppButton>
            <AppButton type="submit" form="edit-session-details-form" :loading="editSaving">
              Save Changes
            </AppButton>
          </div>
        </template>
      </AppModal>
    </template>
  </div>
</template>
