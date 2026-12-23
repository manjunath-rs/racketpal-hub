<script setup lang="ts">
import type { RsvpAction, RsvpStatus, SessionStatus } from '@racketpal/shared'
import { Check, Clock, HelpCircle, X } from 'lucide-vue-next'

const props = defineProps<{
  sessionId: string
  sessionStatus: SessionStatus
  goingCount: number
  maxPlayers: number
  waitlistCount: number
  maxWaitlistPlayers?: number | null
  currentRsvp?: RsvpStatus | null
  currentWaitlistPosition?: number | null
}>()

const emit = defineEmits<{
  updated: []
}>()

const { isAuthenticated } = useAuth()
const { openLogin } = useLoginModal()
const { request, extractApiError } = useApi()
const { getGuestHeaders, getGuestToken, saveGuestToken } = useGuestToken()

const guestName = ref('')
const guestPhone = ref('')
const submitting = ref<RsvpAction | null>(null)
const errorMessage = ref<string | null>(null)

const isClosed = computed(
  () =>
    props.sessionStatus === 'locked' ||
    props.sessionStatus === 'completed' ||
    props.sessionStatus === 'cancelled',
)

const isFullForNewGoing = computed(
  () => props.goingCount >= props.maxPlayers && props.currentRsvp !== 'going',
)

const isWaitlistFull = computed(
  () =>
    isFullForNewGoing.value &&
    props.currentRsvp !== 'waitlist' &&
    props.maxWaitlistPlayers != null &&
    props.waitlistCount >= props.maxWaitlistPlayers,
)

const needsGuestIdentity = computed(
  () => !isAuthenticated.value && !getGuestToken(props.sessionId),
)

const goingButtonLabel = computed(() => {
  if (props.currentRsvp === 'going') return "You're Going"
  if (props.currentRsvp === 'waitlist') {
    return `On Waitlist (#${props.currentWaitlistPosition ?? props.waitlistCount})`
  }
  if (isWaitlistFull.value) {
    return props.maxWaitlistPlayers === 0 ? 'Session Full' : 'Waitlist Full'
  }
  if (isFullForNewGoing.value) {
    return `Join Waitlist (#${props.waitlistCount + 1})`
  }
  return "I'm Going"
})

async function submit(action: RsvpAction) {
  errorMessage.value = null
  if (needsGuestIdentity.value && !guestName.value.trim()) {
    errorMessage.value = 'Please enter your name below to RSVP as a guest (or sign in).'
    return
  }

  submitting.value = action
  try {
    const res = await request<{ guestToken: string | null }>(`/sessions/${props.sessionId}/rsvp`, {
      method: 'POST',
      headers: getGuestHeaders(props.sessionId),
      body: {
        action,
        ...(needsGuestIdentity.value
          ? {
              guestName: guestName.value.trim(),
              guestPhone: guestPhone.value.trim() || undefined,
            }
          : {}),
      },
    })
    if (res.guestToken) {
      saveGuestToken(props.sessionId, res.guestToken)
    }
    emit('updated')
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Could not update RSVP')
  } finally {
    submitting.value = null
  }
}
</script>

<template>
  <AppCard title="Your RSVP">
    <div v-if="isClosed" class="rounded-xl bg-slate-900 px-4 py-3 text-xs text-slate-400">
      RSVPs are closed because this session is <strong class="text-white">{{ sessionStatus }}</strong>.
    </div>

    <div v-else class="space-y-4">
      <div
        v-if="errorMessage"
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
      >
        {{ errorMessage }}
      </div>

      <div
        v-if="needsGuestIdentity"
        class="rounded-xl border border-slate-800 bg-surface-950/70 p-3.5 space-y-3"
      >
        <p class="text-xs text-slate-400">
          Quick Guest RSVP (no account needed) — or
          <button
            type="button"
            class="font-semibold text-brand-400 hover:underline"
            @click="openLogin()"
          >
            Sign In
          </button>
          to track your RSVPs and receive session notifications.
        </p>
        <div class="grid gap-3 sm:grid-cols-2">
          <AppInput
            id="guest-rsvp-name"
            v-model="guestName"
            label="Your Name"
            placeholder="Deepak"
            required
          />
          <AppInput
            id="guest-rsvp-phone"
            v-model="guestPhone"
            label="Phone / WhatsApp (optional)"
            type="tel"
            placeholder="+91 98765 43210"
          />
        </div>
      </div>

      <div class="grid gap-2.5 sm:grid-cols-3">
        <AppButton
          :variant="currentRsvp === 'going' || !isFullForNewGoing ? 'primary' : 'secondary'"
          full-width
          :loading="submitting === 'going'"
          :disabled="submitting !== null || isWaitlistFull"
          @click="submit('going')"
        >
          <Clock v-if="isFullForNewGoing || currentRsvp === 'waitlist'" class="h-4 w-4" />
          <Check v-else class="h-4 w-4" />
          {{ goingButtonLabel }}
        </AppButton>

        <AppButton
          :variant="currentRsvp === 'maybe' ? 'primary' : 'secondary'"
          full-width
          :loading="submitting === 'maybe'"
          :disabled="submitting !== null"
          @click="submit('maybe')"
        >
          <HelpCircle class="h-4 w-4" />
          Maybe
        </AppButton>

        <AppButton
          :variant="currentRsvp === 'declined' ? 'danger' : 'ghost'"
          full-width
          :loading="submitting === 'declined'"
          :disabled="submitting !== null"
          @click="submit('declined')"
        >
          <X class="h-4 w-4" />
          Can't Make It
        </AppButton>
      </div>

      <p
        v-if="currentRsvp === 'waitlist'"
        class="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
      >
        Session is currently full ({{ goingCount }}/{{ maxPlayers }}). You are
        <strong>#{{ currentWaitlistPosition }}</strong> on the FIFO waitlist and will be promoted automatically if a player cancels or another court is added.
      </p>
    </div>
  </AppCard>
</template>
