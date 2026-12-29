<script setup lang="ts">
import type { CourtSurface } from '@racketpal/shared'
import { Check, ExternalLink, MapPin, Plus, Trash2, X } from 'lucide-vue-next'

export interface SessionBookedCourt {
  id: string
  sessionId: string
  courtId: string | null
  courtName: string
  courtNumber: string | null
  surfaceType: CourtSurface
  address: string | null
  mapsUrl: string | null
  startTime: string
  endTime: string
  courtCostMinor: number
  addedPlayerSlots: number
}

const props = withDefaults(
  defineProps<{
    courts: readonly SessionBookedCourt[]
    currency?: string
    isAdmin?: boolean
    removingId?: string | null
  }>(),
  {
    currency: 'INR',
    isAdmin: false,
    removingId: null,
  },
)

const emit = defineEmits<{
  addCourt: []
  removeCourt: [court: SessionBookedCourt, reduceMaxPlayers: boolean]
}>()

const { format } = useMoney()
const confirmingCourtId = ref<string | null>(null)
const reduceSlotsOnRemove = ref(false)

function startRemove(courtId: string) {
  confirmingCourtId.value = courtId
  reduceSlotsOnRemove.value = false
}

function confirmRemove(court: SessionBookedCourt) {
  const shrink = reduceSlotsOnRemove.value
  confirmingCourtId.value = null
  emit('removeCourt', court, shrink)
}
</script>

<template>
  <AppCard :title="`Booked Courts (${courts.length})`">
    <template v-if="isAdmin" #actions>
      <AppButton size="sm" @click="emit('addCourt')">
        <Plus class="h-3.5 w-3.5" />
        Add Court
      </AppButton>
    </template>

    <div v-if="courts.length === 0" class="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
      No individual courts attached yet.
      <button
        v-if="isAdmin"
        type="button"
        class="ml-1 font-semibold text-emerald-700 hover:underline dark:text-brand-400"
        @click="emit('addCourt')"
      >
        + Add a court
      </button>
    </div>

    <ul v-else class="divide-y divide-slate-200/80 dark:divide-slate-800/80">
      <li
        v-for="c in courts"
        :key="c.id"
        class="space-y-2.5 py-3.5 first:pt-0 last:pb-0"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <MapPin class="h-4 w-4 text-emerald-600 dark:text-brand-400" />
              <span class="text-sm font-semibold text-slate-900 dark:text-white">
                {{ c.courtName }}
              </span>
              <span
                v-if="c.courtNumber"
                class="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-transparent"
              >
                {{ c.courtNumber }}
              </span>
              <span
                class="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium capitalize text-emerald-700 dark:bg-brand-500/15 dark:text-brand-300"
              >
                {{ c.surfaceType }}
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>{{ c.startTime.slice(0, 5) }} – {{ c.endTime.slice(0, 5) }}</span>
              <span>•</span>
              <span class="font-medium text-slate-800 dark:text-slate-200">
                {{ format(c.courtCostMinor, currency) }}
              </span>
              <span>•</span>
              <span>+{{ c.addedPlayerSlots }} slots</span>
              <a
                v-if="c.mapsUrl"
                :href="c.mapsUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-brand-400"
              >
                Map
                <ExternalLink class="h-3 w-3" />
              </a>
            </div>
          </div>

          <div v-if="isAdmin && confirmingCourtId !== c.id" class="flex items-center gap-1.5">
            <AppButton
              variant="ghost"
              size="sm"
              :loading="removingId === c.id"
              @click="startRemove(c.id)"
            >
              <Trash2 class="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" />
              <span class="text-rose-600 dark:text-rose-300">Remove</span>
            </AppButton>
          </div>
        </div>

        <div
          v-if="confirmingCourtId === c.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200"
        >
          <label class="flex items-center gap-2 cursor-pointer">
            <input v-model="reduceSlotsOnRemove" type="checkbox" class="accent-rose-500">
            <span>Also reduce max players by {{ c.addedPlayerSlots }} slots</span>
          </label>
          <div class="flex items-center gap-1.5">
            <AppButton
              variant="danger"
              size="sm"
              :loading="removingId === c.id"
              @click="confirmRemove(c)"
            >
              <Check class="h-3.5 w-3.5" />
              Remove Court
            </AppButton>
            <AppButton variant="ghost" size="sm" @click="confirmingCourtId = null">
              <X class="h-3.5 w-3.5" />
              Cancel
            </AppButton>
          </div>
        </div>
      </li>
    </ul>
  </AppCard>
</template>
