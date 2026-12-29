<script setup lang="ts">
import type { CourtSurface } from '@racketpal/shared'
import { MapPin, Plus } from 'lucide-vue-next'
import type { SavedCourt } from '~/components/courts/CourtCard.vue'

definePageMeta({ middleware: 'auth' })

const { request, extractApiError } = useApi()
const { isAdmin } = useAuth()

const selectedSurface = ref<CourtSurface | 'all'>('all')
const modalOpen = ref(false)
const editingCourt = ref<SavedCourt | null>(null)
const errorMessage = ref<string | null>(null)

const { data, pending, refresh } = await useAsyncData(
  'saved-courts',
  async () => {
    const query = selectedSurface.value === 'all' ? '' : `?surfaceType=${selectedSurface.value}`
    const res = await request<{ courts: SavedCourt[] }>(`/courts${query}`)
    return res.courts
  },
  { watch: [selectedSurface], server: false },
)

const courtsList = computed(() => data.value ?? [])

const filters: Array<{ label: string; value: CourtSurface | 'all' }> = [
  { label: 'All Surfaces', value: 'all' },
  { label: 'Wooden', value: 'wooden' },
  { label: 'Synthetic', value: 'synthetic' },
  { label: 'Cement', value: 'cement' },
  { label: 'Other', value: 'other' },
]

function openCreate() {
  editingCourt.value = null
  modalOpen.value = true
}

function openEdit(court: SavedCourt) {
  editingCourt.value = court
  modalOpen.value = true
}

async function handleRemove(court: SavedCourt) {
  errorMessage.value = null
  try {
    await request(`/courts/${court.id}`, { method: 'DELETE' })
    await refresh()
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Could not remove court')
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 dark:text-white">
          Saved Courts Directory
        </h1>
        <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Shared club badminton venues with hall numbers, surface types, and Google Maps links.
        </p>
      </div>
      <AppButton v-if="isAdmin" @click="openCreate">
        <Plus class="h-4 w-4" />
        Add Court
      </AppButton>
    </div>

    <div class="flex flex-wrap gap-2">
      <button
        v-for="f in filters"
        :key="f.value"
        type="button"
        :class="[
          'rounded-full px-3.5 py-1.5 text-xs font-medium transition ring-1',
          selectedSurface === f.value
            ? 'bg-emerald-500/15 text-emerald-800 ring-emerald-600/30 dark:bg-brand-500/20 dark:text-brand-300 dark:ring-brand-500/40'
            : 'bg-white/80 text-slate-600 ring-slate-200 hover:text-slate-900 dark:bg-surface-900 dark:text-slate-400 dark:ring-slate-800 dark:hover:text-white',
        ]"
        @click="selectedSurface = f.value"
      >
        {{ f.label }}
      </button>
    </div>

    <div
      v-if="errorMessage"
      class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
    >
      {{ errorMessage }}
    </div>

    <div v-if="pending" class="grid gap-4 sm:grid-cols-2">
      <div
        v-for="n in 2"
        :key="n"
        class="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white/60 dark:border-slate-800 dark:bg-surface-900/50"
      />
    </div>

    <div v-else-if="courtsList.length === 0">
      <AppCard>
        <div class="flex flex-col items-center justify-center py-8 text-center">
          <span class="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-700 dark:bg-brand-500/15 dark:text-brand-400">
            <MapPin class="h-6 w-6" />
          </span>
          <h2 class="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            No saved courts yet
          </h2>
          <p class="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
            <template v-if="isAdmin">
              Add your club's regular badminton courts once so everyone can view them and you can select them when scheduling sessions.
            </template>
            <template v-else>
              No club courts have been added yet. Ask a club Admin to add your regular badminton venues.
            </template>
          </p>
          <AppButton v-if="isAdmin" class="mt-4" @click="openCreate">
            <Plus class="h-4 w-4" />
            Add Your First Court
          </AppButton>
        </div>
      </AppCard>
    </div>

    <div v-else class="grid gap-4 sm:grid-cols-2">
      <CourtsCourtCard
        v-for="court in courtsList"
        :key="court.id"
        :court="court"
        :can-manage="Boolean(court.canManage && isAdmin)"
        @edit="openEdit"
        @remove="handleRemove"
      />
    </div>

    <CourtsCourtFormModal
      v-if="isAdmin"
      v-model="modalOpen"
      :court="editingCourt"
      @saved="() => refresh()"
      @removed="() => refresh()"
    />
  </div>
</template>
