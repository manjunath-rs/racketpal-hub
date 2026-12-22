<script setup lang="ts">
import type { CourtSurface } from '@racketpal/shared'
import { Check, ExternalLink, MapPin, Pencil, Trash2, Users, X } from 'lucide-vue-next'

export interface SavedCourt {
  id: string
  groupId: string | null
  createdBy: string
  name: string
  address: string | null
  mapsUrl: string | null
  defaultCourtNumber: string | null
  hallNumber: string | null
  surfaceType: CourtSurface
  hourlyRateMinor: number
  currency: string
  defaultPlayersPerCourt: number
  notes: string | null
  isArchived: boolean
  canManage?: boolean
}

const props = withDefaults(
  defineProps<{
    court: SavedCourt
    canManage?: boolean
  }>(),
  {
    canManage: false,
  },
)

const emit = defineEmits<{
  edit: [court: SavedCourt]
  remove: [court: SavedCourt]
}>()

const confirmingRemove = ref(false)

const surfaceLabels: Record<CourtSurface, string> = {
  wooden: 'Wooden',
  synthetic: 'Synthetic',
  cement: 'Cement',
  other: 'Other',
}

function handleConfirmRemove() {
  confirmingRemove.value = false
  emit('remove', props.court)
}
</script>

<template>
  <AppCard>
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="truncate text-base font-semibold text-white">
            {{ props.court.name }}
          </h3>
          <span
            class="rounded-full bg-brand-500/15 px-2.5 py-0.5 text-xs font-medium text-brand-400 ring-1 ring-brand-500/25"
          >
            {{ surfaceLabels[props.court.surfaceType] }}
          </span>
          <span
            v-if="props.court.hallNumber"
            class="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300"
          >
            {{ /^hall/i.test(props.court.hallNumber) ? props.court.hallNumber : `Hall ${props.court.hallNumber}` }}
          </span>
          <span
            v-if="props.court.defaultCourtNumber"
            class="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300"
          >
            {{ props.court.defaultCourtNumber }}
          </span>
        </div>

        <p v-if="props.court.address" class="mt-1.5 flex items-center gap-1.5 text-xs text-slate-400">
          <MapPin class="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span class="truncate">{{ props.court.address }}</span>
        </p>
      </div>

      <div v-if="props.canManage && !confirmingRemove" class="flex shrink-0 items-center gap-1.5">
        <AppButton variant="secondary" size="sm" @click="emit('edit', props.court)">
          <Pencil class="h-3.5 w-3.5" />
          Edit
        </AppButton>
        <AppButton variant="ghost" size="sm" @click="confirmingRemove = true">
          <Trash2 class="h-3.5 w-3.5 text-rose-400" />
          <span class="text-rose-300">Remove</span>
        </AppButton>
      </div>
    </div>

    <div
      v-if="confirmingRemove"
      class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
    >
      <span>Remove <strong>{{ props.court.name }}</strong>?</span>
      <div class="flex items-center gap-1.5">
        <AppButton variant="danger" size="sm" @click="handleConfirmRemove">
          <Check class="h-3.5 w-3.5" />
          Remove
        </AppButton>
        <AppButton variant="ghost" size="sm" @click="confirmingRemove = false">
          <X class="h-3.5 w-3.5" />
          Cancel
        </AppButton>
      </div>
    </div>

    <div class="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
      <span class="inline-flex items-center gap-1.5">
        <Users class="h-3.5 w-3.5 text-slate-500" />
        {{ props.court.defaultPlayersPerCourt }} players / court
      </span>
      <a
        v-if="props.court.mapsUrl"
        :href="props.court.mapsUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex items-center gap-1 font-medium text-brand-400 hover:underline"
      >
        Google Maps
        <ExternalLink class="h-3 w-3" />
      </a>
    </div>

    <p v-if="props.court.notes" class="mt-2.5 rounded-lg bg-surface-950/70 px-3 py-2 text-xs text-slate-400">
      {{ props.court.notes }}
    </p>
  </AppCard>
</template>
