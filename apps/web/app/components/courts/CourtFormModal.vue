<script setup lang="ts">
import type { CourtSurface } from '@racketpal/shared'
import { Trash2 } from 'lucide-vue-next'
import type { SavedCourt } from './CourtCard.vue'

const open = defineModel<boolean>({ default: false })

const props = withDefaults(
  defineProps<{
    court?: SavedCourt | null
  }>(),
  {
    court: null,
  },
)

const emit = defineEmits<{
  saved: [court: SavedCourt]
  removed: [courtId: string]
}>()

const { request, extractApiError } = useApi()

const name = ref('')
const address = ref('')
const mapsUrl = ref('')
const defaultCourtNumber = ref('')
const hallNumber = ref('')
const surfaceType = ref<CourtSurface>('wooden')
const defaultPlayersPerCourt = ref<number | string>(4)
const notes = ref('')

const saving = ref(false)
const removing = ref(false)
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
      hallNumber.value = c.hallNumber ?? ''
      surfaceType.value = c.surfaceType
      defaultPlayersPerCourt.value = c.defaultPlayersPerCourt
      notes.value = c.notes ?? ''
    } else {
      name.value = ''
      address.value = ''
      mapsUrl.value = ''
      defaultCourtNumber.value = ''
      hallNumber.value = ''
      surfaceType.value = 'wooden'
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
      name: name.value,
      address: address.value || null,
      mapsUrl: mapsUrl.value || null,
      defaultCourtNumber: defaultCourtNumber.value || null,
      hallNumber: hallNumber.value || null,
      surfaceType: surfaceType.value,
      hourlyRateMinor: props.court?.hourlyRateMinor ?? 0,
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

async function handleRemove() {
  if (!props.court) return
  removing.value = true
  errorMessage.value = null
  try {
    await request(`/courts/${props.court.id}`, { method: 'DELETE' })
    emit('removed', props.court.id)
    open.value = false
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Failed to remove court')
  } finally {
    removing.value = false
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
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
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
          id="court-hall"
          v-model="hallNumber"
          label="Hall no"
          placeholder="Hall 2"
        />
        <AppInput
          id="court-number"
          v-model="defaultCourtNumber"
          label="Court no"
          placeholder="Court 3"
        />
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <AppSelect
          id="court-surface"
          v-model="surfaceType"
          label="Surface Type"
          :options="surfaceOptions"
          required
        />
        <AppInput
          id="court-players"
          v-model="defaultPlayersPerCourt"
          label="Default Players / Court"
          type="number"
          :min="2"
          :max="24"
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
      <div class="flex flex-wrap items-center justify-between gap-2">
        <AppButton
          v-if="props.court"
          variant="danger"
          size="sm"
          :loading="removing"
          :disabled="saving"
          @click="handleRemove"
        >
          <Trash2 class="h-3.5 w-3.5" />
          Remove Court
        </AppButton>
        <div class="ml-auto flex items-center gap-2">
          <AppButton variant="ghost" @click="open = false">
            Cancel
          </AppButton>
          <AppButton type="submit" form="court-form" :loading="saving" :disabled="removing">
            {{ props.court ? 'Save Changes' : 'Save Court' }}
          </AppButton>
        </div>
      </div>
    </template>
  </AppModal>
</template>
