<script setup lang="ts">
import { LogIn, UserPlus } from 'lucide-vue-next'

const { isOpen, mode, redirectTo, close } = useLoginModal()
const { login, register } = useAuth()
const { extractApiError } = useApi()

const name = ref('')
const email = ref('')
const phone = ref('')
const password = ref('')
const loading = ref(false)
const errorMessage = ref<string | null>(null)
const isDev = import.meta.dev

const demoUsers = [
  { label: 'Rahul (Admin)', email: 'rahul@racketpal.test' },
  { label: 'Priya (Player)', email: 'priya@racketpal.test' },
  { label: 'Deepak (Player • Waitlist)', email: 'deepak@racketpal.test' },
] as const

watch(isOpen, (open) => {
  if (open) {
    errorMessage.value = null
  }
})

watch(mode, () => {
  errorMessage.value = null
})

function fillDemoUser(demoEmail: string) {
  mode.value = 'login'
  email.value = demoEmail
  password.value = 'Password123!'
  errorMessage.value = null
}

async function handleSubmit() {
  errorMessage.value = null
  loading.value = true
  try {
    if (mode.value === 'login') {
      await login({ email: email.value, password: password.value })
    } else {
      await register({
        name: name.value,
        email: email.value,
        password: password.value,
        phone: phone.value || undefined,
      })
    }

    const nextPath = redirectTo.value
    password.value = ''
    close()
    if (nextPath) {
      await navigateTo(nextPath)
    }
  } catch (err) {
    errorMessage.value = extractApiError(
      err,
      mode.value === 'login' ? 'Invalid email or password' : 'Could not create account',
    )
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AppModal
    v-model="isOpen"
    :title="mode === 'login' ? 'Sign In to RacketPalHub' : 'Create Your Account'"
    :subtitle="
      mode === 'login'
        ? 'Sign in to manage your badminton sessions, saved courts, and player status.'
        : 'Join RacketPalHub to RSVP, track player status, and get weekly session notifications.'
    "
  >
    <div class="space-y-4">
      <div class="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100/90 p-1 text-xs font-semibold dark:border-slate-800 dark:bg-surface-950">
        <button
          type="button"
          :class="[
            'rounded-lg py-2 transition',
            mode === 'login'
              ? 'bg-white text-emerald-700 shadow-2xs ring-1 ring-inset ring-emerald-500/30 dark:bg-brand-500/20 dark:text-brand-300 dark:shadow-none dark:ring-brand-500/40'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
          ]"
          @click="mode = 'login'"
        >
          Sign In
        </button>
        <button
          type="button"
          :class="[
            'rounded-lg py-2 transition',
            mode === 'register'
              ? 'bg-white text-emerald-700 shadow-2xs ring-1 ring-inset ring-emerald-500/30 dark:bg-brand-500/20 dark:text-brand-300 dark:shadow-none dark:ring-brand-500/40'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
          ]"
          @click="mode = 'register'"
        >
          Create Account
        </button>
      </div>

      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div
          v-if="errorMessage"
          class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
        >
          {{ errorMessage }}
        </div>

        <AppInput
          v-if="mode === 'register'"
          id="popup-reg-name"
          v-model="name"
          label="Full Name"
          placeholder="Rahul Sharma"
          autocomplete="name"
          required
        />

        <AppInput
          id="popup-auth-email"
          v-model="email"
          label="Email"
          type="email"
          placeholder="you@example.com"
          autocomplete="email"
          required
        />

        <AppInput
          v-if="mode === 'register'"
          id="popup-reg-phone"
          v-model="phone"
          label="WhatsApp / Phone (optional)"
          type="tel"
          placeholder="+91 98765 43210"
        />

        <AppInput
          id="popup-auth-password"
          :key="mode"
          v-model="password"
          label="Password"
          type="password"
          :placeholder="mode === 'login' ? '••••••••' : 'Minimum 8 characters'"
          :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
          required
        />

        <AppButton type="submit" full-width :loading="loading">
          <LogIn v-if="mode === 'login'" class="h-4 w-4" />
          <UserPlus v-else class="h-4 w-4" />
          {{ mode === 'login' ? 'Sign In' : 'Create Account' }}
        </AppButton>
      </form>

      <div
        v-if="isDev && mode === 'login'"
        class="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-surface-950/70"
      >
        <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Dev Quick-Fill Test Users
        </p>
        <div class="flex flex-wrap gap-2">
          <AppButton
            v-for="u in demoUsers"
            :key="u.email"
            type="button"
            variant="secondary"
            size="sm"
            @click="fillDemoUser(u.email)"
          >
            {{ u.label }}
          </AppButton>
        </div>
      </div>
    </div>
  </AppModal>
</template>
