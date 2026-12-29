<script setup lang="ts">
import type { CourtSurface } from '@racketpal/shared'
import type { SavedCourt } from './CourtCard.vue'
import type { WaitlistParticipant } from '../sessions/WaitlistPanel.vue'

const open = defineModel<boolean>({ default: false })

const props = defineProps<{
  sessionId: string
  defaultStartTime: string
  defaultEndTime: string
  currentMaxPlayers: number
  waitlist: readonly WaitlistParticipant[]
}>()

const emit = defineEmits<{
  added: []
}>()

const { request, extractApiError } = useApi()

const savedCourts = ref<SavedCourt[]>([])
const selectedCourtId = ref<string>('custom')
const courtName = ref('')
const courtNumber = ref('')
const surfaceType = ref<CourtSurface>('wooden')
const address = ref('')
const mapsUrl = ref('')
const startTime = ref('07:00')
const endTime = ref('09:00')
const courtCostMajor = ref<number | string>(600)
const addedPlayerSlots = ref<number | string>(4)
const expandMaxPlayers = ref(true)
const saveToDirectory = ref(false)

const saving = ref(false)
const errorMessage = ref<string | null>(null)

const surfaceOptions = [
  { label: 'Wooden', value: 'wooden' },
  { label: 'Synthetic', value: 'synthetic' },
  { label: 'Cement', value: 'cement' },
  { label: 'Other', value: 'other' },
] as const

const courtSelectOptions = computed(() => [
  { label: '+ Enter new court details', value: 'custom' },
  ...savedCourts.value.map((c) => ({
    label: `${c.name}${c.defaultCourtNumber ? ` (${c.defaultCourtNumber})` : ''} — ${c.surfaceType}`,
    value: c.id,
  })),
])

const promotedPreview = computed(() => {
  if (!expandMaxPlayers.value) return []
  const slots = Math.max(0, Number(addedPlayerSlots.value || 0))
  return props.waitlist.slice(0, slots)
})

watch(open, async (isOpen) => {
  if (!isOpen) return
  errorMessage.value = null
  startTime.value = props.defaultStartTime.slice(0, 5)
  endTime.value = props.defaultEndTime.slice(0, 5)
  expandMaxPlayers.value = true
  saveToDirectory.value = false
  try {
    const res = await request<{ courts: SavedCourt[] }>('/courts')
    savedCourts.value = res.courts
  } catch {
    savedCourts.value = []
  }
})

watch(selectedCourtId, (id) => {
  const found = savedCourts.value.find((c) => c.id === id)
  if (!found) return
  courtName.value = found.name
  courtNumber.value = found.defaultCourtNumber ?? ''
  surfaceType.value = found.surfaceType
  address.value = found.address ?? ''
  mapsUrl.value = found.mapsUrl ?? ''
  courtCostMajor.value = Math.round(found.hourlyRateMinor) / 100
  addedPlayerSlots.value = found.defaultPlayersPerCourt
  saveToDirectory.value = false
})

async function handleSubmit() {
  saving.value = true
  errorMessage.value = null
  try {
    await request(`/sessions/${props.sessionId}/courts`, {
      method: 'POST',
      body: {
        courtId: selectedCourtId.value !== 'custom' ? selectedCourtId.value : null,
        courtName: courtName.value,
        courtNumber: courtNumber.value || null,
        surfaceType: surfaceType.value,
        address: address.value || null,
        mapsUrl: mapsUrl.value || null,
        startTime: startTime.value,
        endTime: endTime.value,
        courtCostMinor: Math.max(0, Math.round(Number(courtCostMajor.value || 0) * 100)),
        addedPlayerSlots: Math.max(1, Number(addedPlayerSlots.value || 4)),
        expandMaxPlayers: expandMaxPlayers.value,
        saveToDirectory: selectedCourtId.value === 'custom' && saveToDirectory.value,
      },
    })
    emit('added')
    open.value = false
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Failed to add court to session')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppModal
    v-model="open"
    title="Add Court to Session"
    subtitle="Expand capacity, update court cost, and auto-promote waitlisted friends in FIFO order."
  >
    <form id="add-session-court-form" class="space-y-4" @submit.prevent="handleSubmit">
      <div
        v-if="errorMessage"
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
      >
        {{ errorMessage }}
      </div>

      <AppSelect
        id="sc-saved"
        v-model="selectedCourtId"
        label="Pick Saved Court"
        :options="courtSelectOptions"
      />

      <AppInput
        id="sc-name"
        v-model="courtName"
        label="Court / Venue Name"
        placeholder="PlayArena Badminton"
        required
      />

      <div class="grid gap-3 sm:grid-cols-2">
        <AppInput
          id="sc-number"
          v-model="courtNumber"
          label="Court Number"
          placeholder="Court 4"
        />
        <AppSelect
          id="sc-surface"
          v-model="surfaceType"
          label="Surface"
          :options="surfaceOptions"
          required
        />
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <AppInput id="sc-start" v-model="startTime" label="Start Time" type="time" required />
        <AppInput id="sc-end" v-model="endTime" label="End Time" type="time" required />
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <AppInput
          id="sc-cost"
          v-model="courtCostMajor"
          label="Court Slot Cost (₹)"
          type="number"
          required
        />
        <AppInput
          id="sc-slots"
          v-model="addedPlayerSlots"
          label="Added Player Slots"
          type="number"
          required
        />
      </div>

      <AppInput
        id="sc-maps"
        v-model="mapsUrl"
        label="Google Maps Link (optional)"
        type="url"
        placeholder="https://maps.google.com/?q=PlayArena"
      />

      <div class="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 text-xs dark:border-slate-800 dark:bg-surface-950/70">
        <label class="flex items-start gap-2.5 text-slate-800 cursor-pointer dark:text-slate-200">
          <input v-model="expandMaxPlayers" type="checkbox" class="mt-0.5 accent-emerald-600 dark:accent-emerald-500">
          <span>
            Auto-increase max players ({{ currentMaxPlayers }} ->
            <strong>{{ currentMaxPlayers + Number(addedPlayerSlots || 0) }}</strong>) & promote waitlisted players
          </span>
        </label>

        <label
          v-if="selectedCourtId === 'custom'"
          class="flex items-start gap-2.5 text-slate-700 cursor-pointer dark:text-slate-300"
        >
          <input v-model="saveToDirectory" type="checkbox" class="mt-0.5 accent-emerald-600 dark:accent-emerald-500">
          <span>Also save this court to my directory for reuse</span>
        </label>
      </div>

      <div
        v-if="promotedPreview.length > 0"
        class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200"
      >
        Will automatically confirm from waitlist:
        <strong>
          {{ promotedPreview.map((p) => `#${p.waitlistPosition} ${p.displayName}`).join(', ') }}
        </strong>
      </div>
    </form>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <AppButton variant="ghost" @click="open = false">
          Cancel
        </AppButton>
        <AppButton type="submit" form="add-session-court-form" :loading="saving">
          Add Court & Update Split
        </AppButton>
      </div>
    </template>
  </AppModal>
</template>
