<script setup lang="ts">
import type { CourtSurface } from '@racketpal/shared'
import type { SavedCourt } from './CourtCard.vue'

const open = defineModel<boolean>({ default: false })

const props = withDefaults(
  defineProps<{
    court?: SavedCourt | null
    groupId?: string | null
  }>(),
  {
    court: null,
    groupId: null,
  },
)

const emit = defineEmits<{
  saved: [court: SavedCourt]
}>()

const { request, extractApiError } = useApi()

const name = ref('')
const address = ref('')
const mapsUrl = ref('')
const defaultCourtNumber = ref('')
const surfaceType = ref<CourtSurface>('wooden')
const hourlyRateMajor = ref<number | string>(500)
const defaultPlayersPerCourt = ref<number | string>(4)
const notes = ref('')

const saving = ref(false)
const errorMessage = ref<string | null>(null)

const surfaceOptions = [
  { label: 'Wooden', value: 'wooden' },
  { label: 'Synthetic', value: 'synthetic' },
  { label: 'Cement', value: 'cement' },
  { label: 'Other', value: 'other' },
] as const

watch(
  [open, () => props.court],
  ([isOpen, c]) => {
    if (!isOpen) return
    errorMessage.value = null
    if (c) {
      name.value = c.name
      address.value = c.address ?? ''
      mapsUrl.value = c.mapsUrl ?? ''
      defaultCourtNumber.value = c.defaultCourtNumber ?? ''
      surfaceType.value = c.surfaceType
      hourlyRateMajor.value = Math.round(c.hourlyRateMinor) / 100
      defaultPlayersPerCourt.value = c.defaultPlayersPerCourt
      notes.value = c.notes ?? ''
    } else {
      name.value = ''
      address.value = ''
      mapsUrl.value = ''
      defaultCourtNumber.value = ''
      surfaceType.value = 'wooden'
      hourlyRateMajor.value = 500
      defaultPlayersPerCourt.value = 4
      notes.value = ''
    }
  },
  { immediate: true },
)

async function handleSubmit() {
  saving.value = true
  errorMessage.value = null
  try {
    const payload = {
      groupId: props.court ? props.court.groupId : props.groupId ?? null,
      name: name.value,
      address: address.value || null,
      mapsUrl: mapsUrl.value || null,
      defaultCourtNumber: defaultCourtNumber.value || null,
      surfaceType: surfaceType.value,
      hourlyRateMinor: Math.max(0, Math.round(Number(hourlyRateMajor.value || 0) * 100)),
      currency: 'INR',
      defaultPlayersPerCourt: Math.max(2, Number(defaultPlayersPerCourt.value || 4)),
      notes: notes.value || null,
    }

    const res = props.court
      ? await request<{ court: SavedCourt }>(`/courts/${props.court.id}`, {
          method: 'PATCH',
          body: payload,
        })
      : await request<{ court: SavedCourt }>('/courts', {
          method: 'POST',
          body: payload,
        })

    emit('saved', res.court)
    open.value = false
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Failed to save court')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppModal
    v-model="open"
    :title="props.court ? 'Edit Saved Court' : 'Add Badminton Court'"
    subtitle="Save court details once and reuse them when creating sessions or expanding waitlists."
  >
    <form id="court-form" class="space-y-4" @submit.prevent="handleSubmit">
      <div
        v-if="errorMessage"
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
      >
        {{ errorMessage }}
      </div>

      <AppInput
        id="court-name"
        v-model="name"
        label="Court / Venue Name"
        placeholder="PlayArena Badminton"
        required
      />

      <div class="grid gap-3 sm:grid-cols-2">
        <AppInput
          id="court-number"
          v-model="defaultCourtNumber"
          label="Default Court Number(s)"
          placeholder="Court 3"
        />
        <AppSelect
          id="court-surface"
          v-model="surfaceType"
          label="Surface Type"
          :options="surfaceOptions"
          required
        />
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <AppInput
          id="court-rate"
          v-model="hourlyRateMajor"
          label="Hourly Price (₹)"
          type="number"
          placeholder="500"
          required
        />
        <AppInput
          id="court-players"
          v-model="defaultPlayersPerCourt"
          label="Default Max Players / Court"
          type="number"
          placeholder="4"
          required
        />
      </div>

      <AppInput
        id="court-address"
        v-model="address"
        label="Venue Address (optional)"
        placeholder="Sarjapur Road, Bengaluru"
      />

      <AppInput
        id="court-maps"
        v-model="mapsUrl"
        label="Google Maps Link (optional)"
        type="url"
        placeholder="https://maps.google.com/?q=PlayArena"
      />

      <AppInput
        id="court-notes"
        v-model="notes"
        label="Notes (optional)"
        placeholder="Non-marking shoes mandatory; parking behind Gate 2"
      />
    </form>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <AppButton variant="ghost" @click="open = false">
          Cancel
        </AppButton>
        <AppButton type="submit" form="court-form" :loading="saving">
          {{ props.court ? 'Save Changes' : 'Save Court' }}
        </AppButton>
      </div>
    </template>
  </AppModal>
</template>
