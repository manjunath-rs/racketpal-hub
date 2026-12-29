<script setup lang="ts">
import type { RsvpAction, RsvpStatus, SessionStatus } from '@racketpal/shared'
import { Check, Clock, HelpCircle, LogIn, UserPlus, X } from 'lucide-vue-next'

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
const { openLogin, openRegister } = useLoginModal()
const { request, extractApiError } = useApi()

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
  if (!isAuthenticated.value) {
    openLogin()
    return
  }

  submitting.value = action
  try {
    await request(`/sessions/${props.sessionId}/rsvp`, {
      method: 'POST',
      body: { action },
    })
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
    <div v-if="isClosed" class="rounded-xl bg-slate-100 px-4 py-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">
      RSVPs are closed because this session is <strong class="text-slate-900 dark:text-white">{{ sessionStatus }}</strong>.
    </div>

    <div
      v-else-if="!isAuthenticated"
      class="rounded-xl border border-slate-200 bg-slate-50/90 p-4 space-y-3 dark:border-slate-800 dark:bg-surface-950/70"
    >
      <div class="space-y-1">
        <p class="text-sm font-semibold text-slate-900 dark:text-white">
          Sign in to RSVP for this session
        </p>
        <p class="text-xs text-slate-500 dark:text-slate-400">
          Members sign in once so your spot, waitlist promotions, and payment status stay linked to your account.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <AppButton variant="primary" size="sm" @click="openLogin()">
          <LogIn class="h-4 w-4" />
          Sign In
        </AppButton>
        <AppButton variant="secondary" size="sm" @click="openRegister()">
          <UserPlus class="h-4 w-4" />
          Create Account
        </AppButton>
      </div>
    </div>

    <div v-else class="space-y-4">
      <div
        v-if="errorMessage"
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
      >
        {{ errorMessage }}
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
        class="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200"
      >
        Session is currently full ({{ goingCount }}/{{ maxPlayers }}). You are
        <strong>#{{ currentWaitlistPosition }}</strong> on the FIFO waitlist and will be promoted automatically if a player cancels or another court is added.
      </p>
    </div>
  </AppCard>
</template>
