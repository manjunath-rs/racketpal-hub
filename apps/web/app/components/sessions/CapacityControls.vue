<script setup lang="ts">
import { Check, Minus, Plus, Save } from 'lucide-vue-next'

const props = defineProps<{
  sessionId: string
  maxPlayers: number
  goingCount?: number
  maxWaitlistPlayers: number | null
}>()

const emit = defineEmits<{
  updated: []
}>()

const { request, extractApiError } = useApi()

const minAllowedPlayers = computed(() => Math.max(2, props.goingCount ?? 2))

const playersInput = ref<number | string>(props.maxPlayers)
const waitlistInput = ref<number | string>(
  props.maxWaitlistPlayers !== null ? props.maxWaitlistPlayers : '',
)
const saving = ref(false)
const saved = ref(false)
const errorMessage = ref<string | null>(null)

watch(
  () => [props.maxPlayers, props.maxWaitlistPlayers] as const,
  ([nextPlayers, nextWaitlist]) => {
    playersInput.value = nextPlayers
    waitlistInput.value = nextWaitlist !== null ? nextWaitlist : ''
  },
)

const normalizedPlayers = computed(() =>
  Math.min(64, Math.max(minAllowedPlayers.value, Math.round(Number(playersInput.value || minAllowedPlayers.value)))),
)

const normalizedWaitlist = computed<number | null>(() => {
  if (waitlistInput.value === '' || waitlistInput.value === null) return null
  return Math.min(64, Math.max(0, Math.round(Number(waitlistInput.value))))
})

const hasChanges = computed(
  () =>
    normalizedPlayers.value !== props.maxPlayers ||
    normalizedWaitlist.value !== props.maxWaitlistPlayers,
)

function stepPlayers(delta: number) {
  playersInput.value = Math.min(
    64,
    Math.max(minAllowedPlayers.value, normalizedPlayers.value + delta),
  )
  saved.value = false
}

function stepWaitlist(delta: number) {
  const current = normalizedWaitlist.value ?? 0
  waitlistInput.value = Math.min(64, Math.max(0, current + delta))
  saved.value = false
}

async function handleSave() {
  saving.value = true
  saved.value = false
  errorMessage.value = null
  try {
    await request(`/sessions/${props.sessionId}`, {
      method: 'PATCH',
      body: {
        maxPlayers: normalizedPlayers.value,
        maxWaitlistPlayers: normalizedWaitlist.value,
      },
    })
    saved.value = true
    emit('updated')
    setTimeout(() => {
      saved.value = false
    }, 2000)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Could not update player limits')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppCard
    title="Adjust Capacity"
    subtitle="Update #ofPlayers or #ofwaitlist anytime. Increasing #ofPlayers auto-promotes waitlisted players."
  >
    <form class="space-y-3" @submit.prevent="handleSave">
      <div
        v-if="errorMessage"
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300"
      >
        {{ errorMessage }}
      </div>

      <div class="flex flex-wrap items-end gap-4">
        <div class="space-y-1.5">
          <label for="cap-players" class="block text-xs font-medium text-slate-300">
            #ofPlayers
          </label>
          <div class="inline-flex items-center gap-1.5">
            <button
              type="button"
              class="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-surface-950 text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-40"
              :disabled="normalizedPlayers <= minAllowedPlayers || saving"
              aria-label="Decrease #ofPlayers"
              @click="stepPlayers(-1)"
            >
              <Minus class="h-4 w-4" />
            </button>
            <input
              id="cap-players"
              v-model="playersInput"
              type="number"
              :min="minAllowedPlayers"
              max="64"
              required
              class="h-10 w-20 rounded-xl border border-slate-700 bg-surface-950 px-3 text-center text-sm font-semibold text-white focus:border-brand-500 focus:outline-none"
            >
            <button
              type="button"
              class="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-surface-950 text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-40"
              :disabled="normalizedPlayers >= 64 || saving"
              aria-label="Increase #ofPlayers"
              @click="stepPlayers(1)"
            >
              <Plus class="h-4 w-4" />
            </button>
          </div>
        </div>

        <div class="space-y-1.5">
          <label for="cap-waitlist" class="block text-xs font-medium text-slate-300">
            #ofwaitlist
          </label>
          <div class="inline-flex items-center gap-1.5">
            <button
              type="button"
              class="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-surface-950 text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-40"
              :disabled="(normalizedWaitlist ?? 0) <= 0 || saving"
              aria-label="Decrease #ofwaitlist"
              @click="stepWaitlist(-1)"
            >
              <Minus class="h-4 w-4" />
            </button>
            <input
              id="cap-waitlist"
              v-model="waitlistInput"
              type="number"
              min="0"
              max="64"
              placeholder="∞"
              class="h-10 w-20 rounded-xl border border-slate-700 bg-surface-950 px-3 text-center text-sm font-semibold text-white placeholder:text-slate-500 focus:border-brand-500 focus:outline-none"
            >
            <button
              type="button"
              class="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-surface-950 text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-40"
              :disabled="(normalizedWaitlist ?? 0) >= 64 || saving"
              aria-label="Increase #ofwaitlist"
              @click="stepWaitlist(1)"
            >
              <Plus class="h-4 w-4" />
            </button>
          </div>
        </div>

        <AppButton
          type="submit"
          size="md"
          :loading="saving"
          :disabled="!hasChanges && !saved"
        >
          <Check v-if="saved" class="h-4 w-4" />
          <Save v-else class="h-4 w-4" />
          {{ saved ? 'Updated!' : 'Update Limits' }}
        </AppButton>
      </div>
    </form>
  </AppCard>
</template>
