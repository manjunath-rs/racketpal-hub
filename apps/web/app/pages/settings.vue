<script setup lang="ts">
import { Check, LogOut, Save, Wallet } from 'lucide-vue-next'

definePageMeta({ middleware: 'auth' })

const { user, updateProfile, logoutAll } = useAuth()
const { extractApiError } = useApi()

const name = ref(user.value?.name ?? '')
const phone = ref(user.value?.phone ?? '')
const defaultPaymentUpi = ref(user.value?.defaultPaymentUpi ?? '')
const defaultPaymentNote = ref(user.value?.defaultPaymentNote ?? '')

watch(
  user,
  (u) => {
    if (!u) return
    name.value = u.name
    phone.value = u.phone ?? ''
    defaultPaymentUpi.value = u.defaultPaymentUpi ?? ''
    defaultPaymentNote.value = u.defaultPaymentNote ?? ''
  },
  { immediate: true },
)

const saving = ref(false)
const saved = ref(false)
const errorMessage = ref<string | null>(null)

async function handleSave() {
  saving.value = true
  saved.value = false
  errorMessage.value = null
  try {
    await updateProfile({
      name: name.value,
      phone: phone.value || null,
      defaultPaymentUpi: defaultPaymentUpi.value || null,
      defaultPaymentNote: defaultPaymentNote.value || null,
    })
    saved.value = true
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Failed to save profile settings')
  } finally {
    saving.value = false
  }
}

async function handleLogoutAll() {
  await logoutAll()
  await navigateTo('/login')
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-white">
        Account & Payment Settings
      </h1>
      <p class="mt-1 text-sm text-slate-400">
        Configure your default UPI ID and payment instructions so new sessions auto-fill them.
      </p>
    </div>

    <AppCard title="Profile & Organizer Payment Details" subtitle="Shown to friends when they owe money for your sessions.">
      <form class="space-y-4" @submit.prevent="handleSave">
        <div
          v-if="errorMessage"
          class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
        >
          {{ errorMessage }}
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <AppInput id="set-name" v-model="name" label="Display Name" required />
          <AppInput
            id="set-phone"
            v-model="phone"
            label="Phone / WhatsApp"
            type="tel"
            placeholder="+91 98765 43210"
          />
        </div>

        <div class="rounded-xl border border-slate-800 bg-surface-950/60 p-4 space-y-4">
          <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-400">
            <Wallet class="h-4 w-4" />
            Default Payment Collection Details
          </div>

          <AppInput
            id="set-upi"
            v-model="defaultPaymentUpi"
            label="Default UPI ID"
            placeholder="rahul@okaxis"
            hint="Friends will see a one-tap Copy & UPI pay button on session pages."
          />

          <AppInput
            id="set-note"
            v-model="defaultPaymentNote"
            label="Default Payment Instructions"
            placeholder="Pay via GPay/PhonePe and attach screenshot in RacketPal."
          />
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <AppButton type="submit" :loading="saving">
            <Check v-if="saved" class="h-4 w-4" />
            <Save v-else class="h-4 w-4" />
            {{ saved ? 'Saved!' : 'Save Settings' }}
          </AppButton>
          <span v-if="user?.email" class="text-xs text-slate-500">
            Signed in as {{ user.email }}
          </span>
        </div>
      </form>
    </AppCard>

    <AppCard
      title="Active Devices & Security"
      subtitle="Revoke refresh tokens across all web and mobile sessions immediately."
    >
      <AppButton variant="danger" size="sm" @click="handleLogoutAll">
        <LogOut class="h-4 w-4" />
        Sign Out From All Devices
      </AppButton>
    </AppCard>
  </div>
</template>
