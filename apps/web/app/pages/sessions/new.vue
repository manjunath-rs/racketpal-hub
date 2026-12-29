<script setup lang="ts">
import {
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  LayoutDashboard,
  Plus,
  Trash2,
} from 'lucide-vue-next'
import type { SavedCourt } from '~/components/courts/CourtCard.vue'

definePageMeta({ middleware: 'admin' })

interface ScheduleSlot {
  uid: number
  sessionDate: string
  startTime: string
  endTime: string
  maxPlayers: number | string
  maxWaitlistPlayers: number | string
}

interface CreatedSessionSummary {
  id: string
  title: string
  sessionDate: string
  startTime: string
  endTime: string
  maxPlayers: number
  maxWaitlistPlayers: number | null
  inviteToken: string
}

const config = useRuntimeConfig()
const { request, extractApiError } = useApi()

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date()
    fallback.setDate(fallback.getDate() + 1)
    return formatLocalIsoDate(fallback)
  }
  base.setDate(base.getDate() + days)
  return formatLocalIsoDate(base)
}

let nextSlotUid = 1
const tomorrowDate = new Date()
tomorrowDate.setDate(tomorrowDate.getDate() + 1)
const tomorrow = formatLocalIsoDate(tomorrowDate)

const title = ref('Badminton Session')
const savedCourts = ref<SavedCourt[]>([])
const selectedCourtId = ref('')
const venue = ref('')
const notes = ref('')
const slots = ref<ScheduleSlot[]>([
  {
    uid: nextSlotUid++,
    sessionDate: tomorrow,
    startTime: '07:00',
    endTime: '09:00',
    maxPlayers: 6,
    maxWaitlistPlayers: 4,
  },
])

const submitting = ref(false)
const errorMessage = ref<string | null>(null)
const createdSessions = ref<CreatedSessionSummary[]>([])
const copiedId = ref<string | null>(null)
const copiedAll = ref(false)

const courtOptions = computed(() => [
  { label: 'Select a court (optional)', value: '' },
  ...savedCourts.value.map((c) => {
    const details = [
      c.hallNumber
        ? /^hall/i.test(c.hallNumber)
          ? c.hallNumber
          : `Hall ${c.hallNumber}`
        : null,
      c.defaultCourtNumber,
    ]
      .filter(Boolean)
      .join(', ')
    return {
      label: `${c.name}${details ? ` (${details})` : ''} • ${c.surfaceType}`,
      value: c.id,
    }
  }),
])

const selectedCourt = computed(
  () => savedCourts.value.find((c) => c.id === selectedCourtId.value) ?? null,
)

watch(selectedCourt, (court) => {
  if (court) {
    venue.value = court.name
  }
})

onMounted(async () => {
  try {
    const res = await request<{ courts: SavedCourt[] }>('/courts')
    savedCourts.value = res.courts
  } catch {
    savedCourts.value = []
  }
})

function addSlot() {
  const last = slots.value[slots.value.length - 1]
  slots.value.push({
    uid: nextSlotUid++,
    sessionDate: last ? addDaysIso(last.sessionDate, 1) : tomorrow,
    startTime: last?.startTime ?? '07:00',
    endTime: last?.endTime ?? '09:00',
    maxPlayers: last?.maxPlayers ?? 6,
    maxWaitlistPlayers: last?.maxWaitlistPlayers ?? 4,
  })
}

function removeSlot(uid: number) {
  if (slots.value.length <= 1) return
  slots.value = slots.value.filter((s) => s.uid !== uid)
}

function resetForm() {
  createdSessions.value = []
  errorMessage.value = null
  slots.value = [
    {
      uid: nextSlotUid++,
      sessionDate: tomorrow,
      startTime: '07:00',
      endTime: '09:00',
      maxPlayers: 6,
      maxWaitlistPlayers: 4,
    },
  ]
}

function buildInviteUrl(inviteToken: string) {
  return `${config.public.appUrl}/invite/${inviteToken}`
}

async function copySingleInvite(session: CreatedSessionSummary) {
  if (!import.meta.client) return
  await navigator.clipboard.writeText(buildInviteUrl(session.inviteToken))
  copiedId.value = session.id
  setTimeout(() => {
    if (copiedId.value === session.id) copiedId.value = null
  }, 2000)
}

async function copyAllInvites() {
  if (!import.meta.client || createdSessions.value.length === 0) return
  const lines = [
    `🏸 *${title.value}* — Upcoming Sessions:`,
    '',
    ...createdSessions.value.map(
      (s) =>
        `📅 ${s.sessionDate} • ${s.startTime.slice(0, 5)}–${s.endTime.slice(0, 5)}\n${buildInviteUrl(s.inviteToken)}`,
    ),
  ]
  await navigator.clipboard.writeText(lines.join('\n'))
  copiedAll.value = true
  setTimeout(() => {
    copiedAll.value = false
  }, 2000)
}

async function handleSubmit() {
  errorMessage.value = null
  for (let i = 0; i < slots.value.length; i++) {
    const s = slots.value[i]!
    if (s.endTime <= s.startTime) {
      errorMessage.value =
        slots.value.length > 1
          ? `Slot ${i + 1}: End time must be after start time.`
          : 'End time must be after start time.'
      return
    }
  }

  submitting.value = true
  createdSessions.value = []

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
  const created: CreatedSessionSummary[] = []

  try {
    for (const slot of slots.value) {
      const memberCount = Math.min(64, Math.max(2, Math.round(Number(slot.maxPlayers || 4))))
      const waitlistLimit = Math.min(
        64,
        Math.max(0, Math.round(Number(slot.maxWaitlistPlayers || 0))),
      )

      const court = selectedCourt.value
      const resolvedVenue = venue.value.trim() || court?.name || 'Club Venue'
      const res = await request<{ session: CreatedSessionSummary }>('/sessions', {
        method: 'POST',
        body: {
          title: title.value,
          sessionDate: slot.sessionDate,
          startTime: slot.startTime,
          endTime: slot.endTime,
          timezone,
          venue: resolvedVenue,
          courtDetails: court?.defaultCourtNumber || null,
          notes: notes.value || null,
          maxPlayers: memberCount,
          maxWaitlistPlayers: waitlistLimit,
          pricingMode: 'fixed_per_player',
          baseFeeMinor: 0,
          totalCourtCostMinor: 0,
          shuttleCostMinor: 0,
          currency: 'INR',
          paymentUpi: null,
          paymentInstructions: null,
          creatorIsPlaying: false,
          ...(court
            ? {
                courts: [
                  {
                    courtId: court.id,
                    courtName: court.name,
                    courtNumber: court.defaultCourtNumber || null,
                    surfaceType: court.surfaceType,
                    address: court.address || null,
                    mapsUrl: court.mapsUrl || null,
                    startTime: slot.startTime,
                    endTime: slot.endTime,
                    courtCostMinor: 0,
                    addedPlayerSlots: memberCount,
                  },
                ],
              }
            : {}),
        },
      })

      created.push(res.session)
    }

    if (created.length === 1 && created[0]) {
      await navigateTo(`/sessions/${created[0].id}`)
      return
    }

    createdSessions.value = created
  } catch (err) {
    if (created.length > 0) {
      createdSessions.value = created
    }
    errorMessage.value = extractApiError(err, 'Failed to create badminton session')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900 dark:text-white">
        Schedule Badminton Session
      </h1>
      <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Add one or multiple date &amp; time slots—then share the invite links on WhatsApp.
      </p>
    </div>

    <div
      v-if="errorMessage"
      class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
    >
      {{ errorMessage }}
    </div>

    <!-- Multi-Session Created Summary -->
    <AppCard
      v-if="createdSessions.length > 0"
      :title="`${createdSessions.length} Sessions Created!`"
      subtitle="Share the invite links below or open any session dashboard."
    >
      <template #actions>
        <AppButton variant="secondary" size="sm" @click="copyAllInvites">
          <Check v-if="copiedAll" class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
          <Copy v-else class="h-3.5 w-3.5" />
          {{ copiedAll ? 'Copied All!' : 'Copy All Invites' }}
        </AppButton>
      </template>

      <ul class="divide-y divide-slate-200/80 dark:divide-slate-800/80">
        <li
          v-for="s in createdSessions"
          :key="s.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div>
            <p class="text-sm font-semibold text-slate-900 dark:text-white">
              {{ s.title }}
            </p>
            <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {{ s.sessionDate }} • {{ s.startTime.slice(0, 5) }}–{{ s.endTime.slice(0, 5) }} •
              {{ s.maxPlayers }} players<template v-if="s.maxWaitlistPlayers != null">
                ({{ s.maxWaitlistPlayers }} waitlist)
              </template>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <AppButton variant="secondary" size="sm" @click="copySingleInvite(s)">
              <Check v-if="copiedId === s.id" class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
              <Copy v-else class="h-3.5 w-3.5" />
              {{ copiedId === s.id ? 'Copied!' : 'Copy Invite' }}
            </AppButton>
            <NuxtLink :to="`/sessions/${s.id}/dashboard`">
              <AppButton variant="secondary" size="sm">
                <LayoutDashboard class="h-3.5 w-3.5" />
                Dashboard
              </AppButton>
            </NuxtLink>
            <NuxtLink :to="`/sessions/${s.id}`">
              <AppButton size="sm">
                <ExternalLink class="h-3.5 w-3.5" />
                Open
              </AppButton>
            </NuxtLink>
          </div>
        </li>
      </ul>

      <template #footer>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <NuxtLink to="/">
            <AppButton variant="ghost" size="sm">
              Back to Home
            </AppButton>
          </NuxtLink>
          <AppButton variant="secondary" size="sm" @click="resetForm">
            <Plus class="h-3.5 w-3.5" />
            Create More Sessions
          </AppButton>
        </div>
      </template>
    </AppCard>

    <form v-else class="space-y-6" @submit.prevent="handleSubmit">
      <AppCard title="1. Session Details">
        <div class="space-y-5">
          <div class="grid gap-4 sm:grid-cols-3">
            <AppInput
              id="sess-title"
              v-model="title"
              label="Session Title"
              placeholder="Saturday Morning Smash"
              required
            />
            <div class="space-y-1.5">
              <AppSelect
                id="sess-court"
                v-model="selectedCourtId"
                label="Saved Court"
                :options="courtOptions"
              />
              <p v-if="savedCourts.length === 0" class="text-xs text-slate-500 dark:text-slate-400">
                No saved courts yet.
                <NuxtLink to="/courts" class="font-medium text-emerald-700 hover:underline dark:text-brand-400">
                  Add a court →
                </NuxtLink>
              </p>
            </div>
            <AppInput
              id="sess-venue"
              v-model="venue"
              label="Venue / Location"
              placeholder="PlayArena Badminton"
            />
          </div>

          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Dates &amp; Times ({{ slots.length }})
              </p>
              <AppButton type="button" variant="secondary" size="sm" @click="addSlot">
                <Plus class="h-3.5 w-3.5" />
                Add Date &amp; Time
              </AppButton>
            </div>

            <div class="space-y-3">
              <div
                v-for="(slot, idx) in slots"
                :key="slot.uid"
                class="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5 space-y-3 dark:border-slate-800/90 dark:bg-surface-950/60"
              >
                <div
                  v-if="slots.length > 1"
                  class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400"
                >
                  <span class="font-semibold text-slate-700 dark:text-slate-300">Slot {{ idx + 1 }}</span>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 text-rose-600 transition hover:text-rose-500 dark:text-rose-400 dark:hover:text-rose-300"
                    @click="removeSlot(slot.uid)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>

                <div class="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <AppInput
                    :id="`sess-date-${slot.uid}`"
                    v-model="slot.sessionDate"
                    label="Date"
                    type="date"
                    required
                  />
                  <AppInput
                    :id="`sess-start-${slot.uid}`"
                    v-model="slot.startTime"
                    label="Start Time"
                    type="time"
                    required
                  />
                  <AppInput
                    :id="`sess-end-${slot.uid}`"
                    v-model="slot.endTime"
                    label="End Time"
                    type="time"
                    required
                  />
                  <AppInput
                    :id="`sess-members-${slot.uid}`"
                    v-model="slot.maxPlayers"
                    label="#ofPlayers"
                    type="number"
                    :min="2"
                    :max="64"
                    placeholder="6"
                    required
                  />
                  <AppInput
                    :id="`sess-waitlist-${slot.uid}`"
                    v-model="slot.maxWaitlistPlayers"
                    label="#ofwaitlist"
                    type="number"
                    :min="0"
                    :max="64"
                    placeholder="4"
                    required
                  />
                </div>
              </div>
            </div>
          </div>

          <AppInput
            id="sess-notes"
            v-model="notes"
            label="Session Notes (optional)"
            placeholder="Bring non-marking shoes and water!"
          />
        </div>
      </AppCard>

      <div class="flex items-center justify-end gap-3">
        <NuxtLink to="/">
          <AppButton variant="ghost">
            Cancel
          </AppButton>
        </NuxtLink>
        <AppButton type="submit" size="lg" :loading="submitting">
          <CalendarPlus class="h-4 w-4" />
          {{
            slots.length > 1
              ? `Create ${slots.length} Sessions`
              : 'Create Session & Get Invite Link'
          }}
        </AppButton>
      </div>
    </form>
  </div>
</template>
