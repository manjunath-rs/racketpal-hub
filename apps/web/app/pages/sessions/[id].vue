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
  Lock,
  MapPin,
  MessageCircle,
  Trash2,
  Unlock,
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
const { format } = useMoney()
const { getGuestHeaders } = useGuestToken()

const sessionId = computed(() => String(route.params.id))
const addCourtOpen = ref(false)
const copied = ref(false)
const promotingId = ref<string | null>(null)
const removingCourtId = ref<string | null>(null)
const actionError = ref<string | null>(null)

const { data, pending, refresh } = await useAsyncData<SessionDetailResponse>(
  () => `session-detail-${sessionId.value}`,
  () =>
    request<SessionDetailResponse>(`/sessions/${sessionId.value}`, {
      headers: getGuestHeaders(sessionId.value),
    }),
  { server: false },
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
  const estFee =
    data.value.going[0]?.computedAmountDueMinor ??
    (s.pricingMode === 'fixed_per_player'
      ? s.baseFeeMinor
      : Math.ceil((s.totalCourtCostMinor + s.shuttleCostMinor) / Math.max(1, s.maxPlayers) / 100) *
        100)

  const msg = formatSessionInviteMessage({
    title: s.title,
    dateLabel: s.sessionDate,
    timeLabel: `${s.startTime.slice(0, 5)} – ${s.endTime.slice(0, 5)}`,
    venue: s.venue,
    courtsSummary: courtsSummary || s.courtDetails || undefined,
    mapsUrl,
    goingCount: data.value.sessionSummary.goingCount,
    maxPlayers: data.value.sessionSummary.maxPlayers,
    estimatedFeeMinor: estFee,
    currency: s.currency,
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
</script>

<template>
  <div class="space-y-6">
    <div v-if="pending" class="h-48 animate-pulse rounded-2xl border border-slate-800 bg-surface-900/50" />

    <template v-else-if="data">
      <!-- Header & Share Bar -->
      <AppCard>
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-2xl font-bold text-white">
                {{ data.session.title }}
              </h1>
              <StatusBadge :status="data.sessionSummary.status" />
            </div>

            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
              <span class="inline-flex items-center gap-1.5">
                <Calendar class="h-3.5 w-3.5 text-brand-400" />
                {{ data.session.sessionDate }}
              </span>
              <span class="inline-flex items-center gap-1.5">
                <Clock class="h-3.5 w-3.5 text-brand-400" />
                {{ data.session.startTime.slice(0, 5) }} – {{ data.session.endTime.slice(0, 5) }}
              </span>
              <span class="inline-flex items-center gap-1.5">
                <MapPin class="h-3.5 w-3.5 text-brand-400" />
                {{ data.session.venue }}
              </span>
              <span class="inline-flex items-center gap-1.5">
                <Users class="h-3.5 w-3.5 text-brand-400" />
                <strong>{{ data.sessionSummary.goingCount }} / {{ data.sessionSummary.maxPlayers }}</strong>
                confirmed
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <AppButton variant="secondary" size="sm" @click="copyInvite">
              <Check v-if="copied" class="h-4 w-4 text-brand-400" />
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
            <span class="text-slate-400">
              Total Pool:
              <strong class="text-white">
                {{ format(data.session.totalCourtCostMinor + data.session.shuttleCostMinor, data.session.currency) }}
              </strong>
              (Court {{ format(data.session.totalCourtCostMinor, data.session.currency) }} + Shuttles {{ format(data.session.shuttleCostMinor, data.session.currency) }})
            </span>

            <div class="flex flex-wrap items-center gap-2">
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
                @click="setSessionStatus('cancelled')"
              >
                <XCircle class="h-3.5 w-3.5 text-rose-400" />
                <span class="text-rose-300">Cancel</span>
              </AppButton>
            </div>
          </div>
        </template>
      </AppCard>

      <div
        v-if="actionError"
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
      >
        {{ actionError }}
      </div>

      <!-- RSVP Bar -->
      <SessionsRsvpBar
        :session-id="data.session.id"
        :session-status="data.sessionSummary.status"
        :going-count="data.sessionSummary.goingCount"
        :max-players="data.sessionSummary.maxPlayers"
        :waitlist-count="data.sessionSummary.waitlistCount"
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
        :subtitle="data.session.paymentUpi ? `Pay via UPI: ${data.session.paymentUpi}` : undefined"
      >
        <div v-if="data.going.length === 0" class="py-4 text-center text-xs text-slate-500">
          No confirmed players yet. Share the invite link to fill spots!
        </div>
        <ul v-else class="divide-y divide-slate-800/80">
          <li
            v-for="(player, idx) in data.going"
            :key="player.id"
            class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
          >
            <div class="flex items-center gap-3">
              <span class="text-xs font-mono text-slate-500">{{ idx + 1 }}.</span>
              <div>
                <p class="text-sm font-semibold text-white">
                  {{ player.displayName }}
                  <span v-if="player.isGuest" class="ml-1 text-[11px] font-normal text-slate-400">(Guest)</span>
                </p>
                <p v-if="player.adjustmentReason" class="text-[11px] text-slate-400">
                  {{ player.adjustmentReason }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-2.5">
              <span class="text-sm font-semibold text-slate-200">
                {{ format(player.computedAmountDueMinor, data.session.currency) }}
              </span>
              <StatusBadge :status="player.paymentStatus" />
              <AppButton
                v-if="data.isAdmin"
                variant="ghost"
                size="sm"
                @click="handleRemoveParticipant(player.id)"
              >
                <Trash2 class="h-3.5 w-3.5 text-rose-400" />
              </AppButton>
            </div>
          </li>
        </ul>
      </AppCard>

      <!-- Waitlist Queue -->
      <SessionsWaitlistPanel
        :waitlist="data.waitlist"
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
        :group-id="data.session.groupId"
        :default-start-time="data.session.startTime"
        :default-end-time="data.session.endTime"
        :current-max-players="data.sessionSummary.maxPlayers"
        :waitlist="data.waitlist"
        @added="() => refresh()"
      />
    </template>
  </div>
</template>
