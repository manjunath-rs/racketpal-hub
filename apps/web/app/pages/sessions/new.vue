<script setup lang="ts">
import { calculateSessionPricing, type CourtSurface, type PricingMode } from '@racketpal/shared'
import { CalendarPlus } from 'lucide-vue-next'
import type { SavedCourt } from '~/components/courts/CourtCard.vue'
import type { GroupSummary } from '~/components/groups/GroupFormModal.vue'

definePageMeta({ middleware: 'auth' })

const route = useRoute()
const { request, extractApiError } = useApi()
const { user } = useAuth()
const { format } = useMoney()

const groups = ref<GroupSummary[]>([])
const savedCourts = ref<SavedCourt[]>([])

const selectedGroupId = ref<string>(
  typeof route.query.groupId === 'string' ? route.query.groupId : '',
)
const selectedCourtId = ref<string>('custom')

const title = ref('Badminton Session')
const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
const sessionDate = ref(tomorrow)
const startTime = ref('07:00')
const endTime = ref('09:00')
const venue = ref('')
const courtNumber = ref('')
const surfaceType = ref<CourtSurface>('wooden')
const address = ref('')
const mapsUrl = ref('')
const maxPlayers = ref<number | string>(6)
const pricingMode = ref<PricingMode>('equal_split')
const baseFeeMajor = ref<number | string>(200)
const courtCostMajor = ref<number | string>(1000)
const shuttleCostMajor = ref<number | string>(200)
const paymentUpi = ref(user.value?.defaultPaymentUpi ?? '')
const paymentInstructions = ref(user.value?.defaultPaymentNote ?? '')
const notes = ref('')
const creatorIsPlaying = ref(true)
const saveNewCourtToDirectory = ref(false)

const submitting = ref(false)
const errorMessage = ref<string | null>(null)

const surfaceOptions = [
  { label: 'Wooden', value: 'wooden' },
  { label: 'Synthetic', value: 'synthetic' },
  { label: 'Cement', value: 'cement' },
  { label: 'Other', value: 'other' },
] as const

const pricingModeOptions = [
  { label: 'Equal Split (Court + Shuttles ÷ Going players)', value: 'equal_split' },
  { label: 'Fixed Fee Per Player', value: 'fixed_per_player' },
] as const

const groupOptions = computed(() => [
  { label: 'Standalone session (no group)', value: '' },
  ...groups.value
    .filter((g) => g.myRole === 'admin')
    .map((g) => ({ label: g.name, value: g.id })),
])

const courtOptions = computed(() => [
  { label: '+ Enter court details manually', value: 'custom' },
  ...savedCourts.value.map((c) => ({
    label: `${c.name}${c.defaultCourtNumber ? ` (${c.defaultCourtNumber})` : ''} • ${c.surfaceType}`,
    value: c.id,
  })),
])

onMounted(async () => {
  const [groupsRes, courtsRes] = await Promise.allSettled([
    request<{ groups: GroupSummary[] }>('/groups'),
    request<{ courts: SavedCourt[] }>('/courts'),
  ])
  if (groupsRes.status === 'fulfilled') groups.value = groupsRes.value.groups
  if (courtsRes.status === 'fulfilled') savedCourts.value = courtsRes.value.courts

  if (selectedGroupId.value) {
    applyGroupDefaults(selectedGroupId.value)
  }
})

function applyGroupDefaults(gid: string) {
  const found = groups.value.find((g) => g.id === gid)
  if (!found) return
  if (!venue.value && found.defaultVenue) venue.value = found.defaultVenue
  maxPlayers.value = found.defaultMaxPlayers
  if (found.defaultPaymentUpi) paymentUpi.value = found.defaultPaymentUpi
  if (found.defaultPaymentInstructions) paymentInstructions.value = found.defaultPaymentInstructions
}

watch(selectedGroupId, (gid) => {
  if (gid) applyGroupDefaults(gid)
})

watch(selectedCourtId, (cid) => {
  const found = savedCourts.value.find((c) => c.id === cid)
  if (!found) return
  venue.value = found.name
  courtNumber.value = found.defaultCourtNumber ?? ''
  surfaceType.value = found.surfaceType
  address.value = found.address ?? ''
  mapsUrl.value = found.mapsUrl ?? ''
  maxPlayers.value = found.defaultPlayersPerCourt
  courtCostMajor.value = Math.round(found.hourlyRateMinor) / 100
  saveNewCourtToDirectory.value = false
})

const estimatedPerPlayerMinor = computed(() => {
  const count = Math.max(1, Number(maxPlayers.value || 4))
  const mockPlayers = Array.from({ length: count }, (_, idx) => ({
    id: String(idx),
    rsvpStatus: 'going' as const,
  }))
  const [first] = calculateSessionPricing(
    {
      pricingMode: pricingMode.value,
      baseFeeMinor: Math.max(0, Math.round(Number(baseFeeMajor.value || 0) * 100)),
      totalCourtCostMinor: Math.max(0, Math.round(Number(courtCostMajor.value || 0) * 100)),
      shuttleCostMinor: Math.max(0, Math.round(Number(shuttleCostMajor.value || 0) * 100)),
    },
    mockPlayers,
  )
  return first?.computedAmountDueMinor ?? 0
})

async function handleSubmit() {
  submitting.value = true
  errorMessage.value = null
  try {
    let linkedCourtId: string | null =
      selectedCourtId.value !== 'custom' ? selectedCourtId.value : null

    const courtCostMinor = Math.max(0, Math.round(Number(courtCostMajor.value || 0) * 100))
    const slots = Math.max(2, Number(maxPlayers.value || 4))

    if (!linkedCourtId && saveNewCourtToDirectory.value && venue.value.trim()) {
      const savedRes = await request<{ court: SavedCourt }>('/courts', {
        method: 'POST',
        body: {
          groupId: selectedGroupId.value || null,
          name: venue.value.trim(),
          address: address.value || null,
          mapsUrl: mapsUrl.value || null,
          defaultCourtNumber: courtNumber.value || null,
          surfaceType: surfaceType.value,
          hourlyRateMinor: courtCostMinor,
          currency: 'INR',
          defaultPlayersPerCourt: slots,
        },
      })
      linkedCourtId = savedRes.court.id
    }

    const res = await request<{ session: { id: string } }>('/sessions', {
      method: 'POST',
      body: {
        groupId: selectedGroupId.value || null,
        title: title.value,
        sessionDate: sessionDate.value,
        startTime: startTime.value,
        endTime: endTime.value,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
        venue: venue.value,
        courtDetails: courtNumber.value || null,
        notes: notes.value || null,
        maxPlayers: slots,
        pricingMode: pricingMode.value,
        baseFeeMinor: Math.max(0, Math.round(Number(baseFeeMajor.value || 0) * 100)),
        totalCourtCostMinor: courtCostMinor,
        shuttleCostMinor: Math.max(0, Math.round(Number(shuttleCostMajor.value || 0) * 100)),
        currency: 'INR',
        paymentUpi: paymentUpi.value || null,
        paymentInstructions: paymentInstructions.value || null,
        creatorIsPlaying: creatorIsPlaying.value,
        courts: [
          {
            courtId: linkedCourtId,
            courtName: venue.value,
            courtNumber: courtNumber.value || null,
            surfaceType: surfaceType.value,
            address: address.value || null,
            mapsUrl: mapsUrl.value || null,
            startTime: startTime.value,
            endTime: endTime.value,
            courtCostMinor,
            addedPlayerSlots: slots,
          },
        ],
      },
    })

    await navigateTo(`/sessions/${res.session.id}`)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Failed to create badminton session')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-white">
        Schedule Badminton Session
      </h1>
      <p class="mt-1 text-sm text-slate-400">
        Pick a date, court, fixed player cap, and pricing—then share the invite link on WhatsApp.
      </p>
    </div>

    <form class="space-y-6" @submit.prevent="handleSubmit">
      <div
        v-if="errorMessage"
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
      >
        {{ errorMessage }}
      </div>

      <AppCard title="1. Date, Time & Group">
        <div class="space-y-4">
          <div class="grid gap-4 sm:grid-cols-2">
            <AppSelect
              id="sess-group"
              v-model="selectedGroupId"
              label="Friend Group (optional)"
              :options="groupOptions"
            />
            <AppInput
              id="sess-title"
              v-model="title"
              label="Session Title"
              placeholder="Saturday Morning Smash"
              required
            />
          </div>

          <div class="grid gap-4 sm:grid-cols-3">
            <AppInput id="sess-date" v-model="sessionDate" label="Date" type="date" required />
            <AppInput id="sess-start" v-model="startTime" label="Start Time" type="time" required />
            <AppInput id="sess-end" v-model="endTime" label="End Time" type="time" required />
          </div>
        </div>
      </AppCard>

      <AppCard title="2. Court & Fixed Player Cap" subtitle="Extra players beyond this limit automatically join the FIFO waitlist.">
        <div class="space-y-4">
          <AppSelect
            id="sess-court-pick"
            v-model="selectedCourtId"
            label="Saved Court"
            :options="courtOptions"
          />

          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput
              id="sess-venue"
              v-model="venue"
              label="Venue / Court Name"
              placeholder="PlayArena Badminton"
              required
            />
            <AppInput
              id="sess-court-num"
              v-model="courtNumber"
              label="Court Number"
              placeholder="Court 3"
            />
          </div>

          <div class="grid gap-4 sm:grid-cols-3">
            <AppSelect
              id="sess-surface"
              v-model="surfaceType"
              label="Surface"
              :options="surfaceOptions"
              required
            />
            <AppInput
              id="sess-max"
              v-model="maxPlayers"
              label="Max Confirmed Players"
              type="number"
              required
            />
            <AppInput
              id="sess-maps"
              v-model="mapsUrl"
              label="Google Maps URL"
              type="url"
              placeholder="https://maps.google.com/..."
            />
          </div>

          <div class="flex flex-wrap gap-5 text-xs text-slate-300">
            <label class="flex items-center gap-2 cursor-pointer">
              <input v-model="creatorIsPlaying" type="checkbox" class="accent-emerald-500">
              <span>Count me as Going (occupies 1 slot, marked Waived)</span>
            </label>
            <label v-if="selectedCourtId === 'custom'" class="flex items-center gap-2 cursor-pointer">
              <input v-model="saveNewCourtToDirectory" type="checkbox" class="accent-emerald-500">
              <span>Save this court for future reuse</span>
            </label>
          </div>
        </div>
      </AppCard>

      <AppCard title="3. Pricing & Payment Collection">
        <div class="space-y-4">
          <AppSelect
            id="sess-pricing"
            v-model="pricingMode"
            label="Cost Splitting Mode"
            :options="pricingModeOptions"
            required
          />

          <div v-if="pricingMode === 'fixed_per_player'" class="grid gap-4 sm:grid-cols-2">
            <AppInput
              id="sess-base-fee"
              v-model="baseFeeMajor"
              label="Fixed Fee Per Player (₹)"
              type="number"
              required
            />
          </div>

          <div v-else class="grid gap-4 sm:grid-cols-2">
            <AppInput
              id="sess-court-cost"
              v-model="courtCostMajor"
              label="Court Booking Cost (₹)"
              type="number"
              required
            />
            <AppInput
              id="sess-shuttle-cost"
              v-model="shuttleCostMajor"
              label="Shuttlecock Cost (₹)"
              type="number"
              required
            />
          </div>

          <div class="rounded-xl border border-brand-500/25 bg-brand-500/10 px-4 py-3 text-xs text-brand-200">
            Live estimate when full ({{ maxPlayers }} players):
            <strong class="text-white">{{ format(estimatedPerPlayerMinor) }} / player</strong>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput
              id="sess-upi"
              v-model="paymentUpi"
              label="Organizer UPI ID"
              placeholder="rahul@okaxis"
            />
            <AppInput
              id="sess-pay-inst"
              v-model="paymentInstructions"
              label="Payment Note"
              placeholder="Pay via GPay & attach screenshot"
            />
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
        <NuxtLink to="/groups">
          <AppButton variant="ghost">
            Cancel
          </AppButton>
        </NuxtLink>
        <AppButton type="submit" size="lg" :loading="submitting">
          <CalendarPlus class="h-4 w-4" />
          Create Session & Get Invite Link
        </AppButton>
      </div>
    </form>
  </div>
</template>
