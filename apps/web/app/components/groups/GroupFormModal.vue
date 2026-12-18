<script setup lang="ts">
export interface GroupSummary {
  id: string
  name: string
  description: string | null
  defaultVenue: string | null
  defaultMaxPlayers: number
  defaultCurrency: string
  defaultPaymentUpi: string | null
  defaultPaymentInstructions: string | null
  inviteCode: string
  myRole: 'admin' | 'member'
  memberCount: number
}

const open = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  created: [group: GroupSummary]
}>()

const { request, extractApiError } = useApi()
const { user } = useAuth()

const name = ref('')
const description = ref('')
const defaultVenue = ref('')
const defaultMaxPlayers = ref<number | string>(6)
const defaultPaymentUpi = ref('')
const defaultPaymentInstructions = ref('')

const saving = ref(false)
const errorMessage = ref<string | null>(null)

watch(open, (isOpen) => {
  if (!isOpen) return
  errorMessage.value = null
  name.value = ''
  description.value = ''
  defaultVenue.value = ''
  defaultMaxPlayers.value = 6
  defaultPaymentUpi.value = user.value?.defaultPaymentUpi ?? ''
  defaultPaymentInstructions.value = user.value?.defaultPaymentNote ?? ''
})

async function handleSubmit() {
  saving.value = true
  errorMessage.value = null
  try {
    const res = await request<{ group: GroupSummary }>('/groups', {
      method: 'POST',
      body: {
        name: name.value,
        description: description.value || undefined,
        defaultVenue: defaultVenue.value || undefined,
        defaultMaxPlayers: Math.max(2, Number(defaultMaxPlayers.value || 4)),
        defaultCurrency: 'INR',
        defaultPaymentUpi: defaultPaymentUpi.value || undefined,
        defaultPaymentInstructions: defaultPaymentInstructions.value || undefined,
      },
    })
    emit('created', res.group)
    open.value = false
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Failed to create group')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppModal
    v-model="open"
    title="Create Friend Group"
    subtitle="Save your badminton squad roster, default player cap, and payment UPI."
  >
    <form id="group-form" class="space-y-4" @submit.prevent="handleSubmit">
      <div
        v-if="errorMessage"
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
      >
        {{ errorMessage }}
      </div>

      <AppInput
        id="group-name"
        v-model="name"
        label="Group Name"
        placeholder="Weekend Smashers"
        required
      />

      <AppInput
        id="group-desc"
        v-model="description"
        label="Description (optional)"
        placeholder="Saturday morning doubles crew"
      />

      <div class="grid gap-3 sm:grid-cols-2">
        <AppInput
          id="group-venue"
          v-model="defaultVenue"
          label="Default Venue (optional)"
          placeholder="PlayArena Badminton"
        />
        <AppInput
          id="group-max"
          v-model="defaultMaxPlayers"
          label="Default Max Players"
          type="number"
          required
        />
      </div>

      <AppInput
        id="group-upi"
        v-model="defaultPaymentUpi"
        label="Default Organizer UPI ID (optional)"
        placeholder="rahul@okaxis"
      />

      <AppInput
        id="group-pay-note"
        v-model="defaultPaymentInstructions"
        label="Default Payment Instructions (optional)"
        placeholder="Pay via UPI and click 'I Paid' in RacketPal."
      />
    </form>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <AppButton variant="ghost" @click="open = false">
          Cancel
        </AppButton>
        <AppButton type="submit" form="group-form" :loading="saving">
          Create Group
        </AppButton>
      </div>
    </template>
  </AppModal>
</template>
