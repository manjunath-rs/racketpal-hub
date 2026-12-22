<script setup lang="ts">
import { UserPlus } from 'lucide-vue-next'

definePageMeta({ layout: 'public' })

const route = useRoute()
const { register } = useAuth()
const { extractApiError } = useApi()

const name = ref('')
const email = ref('')
const phone = ref('')
const password = ref('')
const loading = ref(false)
const errorMessage = ref<string | null>(null)

function safeRedirectPath(raw: unknown): string {
  if (typeof raw !== 'string') return '/'
  const trimmed = raw.trim()
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed
  return '/'
}

async function handleSubmit() {
  errorMessage.value = null
  loading.value = true
  try {
    await register({
      name: name.value,
      email: email.value,
      password: password.value,
      phone: phone.value || undefined,
    })
    await navigateTo(safeRedirectPath(route.query.redirect))
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Could not create account')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-md space-y-6 py-6">
    <div class="text-center">
      <NuxtLink to="/" class="inline-flex items-center gap-2 text-lg font-bold text-white">
        <span
          class="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/15 text-xl ring-1 ring-brand-500/30"
        >
          🏸
        </span>
        RacketPal
      </NuxtLink>
      <h1 class="mt-4 text-2xl font-bold text-white">
        Create your account
      </h1>
      <p class="mt-1 text-sm text-slate-400">
        Start organizing badminton sessions, saved courts, and tracking who has paid.
      </p>
    </div>

    <AppCard>
      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div
          v-if="errorMessage"
          class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
        >
          {{ errorMessage }}
        </div>

        <AppInput
          id="reg-name"
          v-model="name"
          label="Full Name"
          placeholder="Rahul Sharma"
          autocomplete="name"
          required
        />

        <AppInput
          id="reg-email"
          v-model="email"
          label="Email"
          type="email"
          placeholder="you@example.com"
          autocomplete="email"
          required
        />

        <AppInput
          id="reg-phone"
          v-model="phone"
          label="WhatsApp / Phone (optional)"
          type="tel"
          placeholder="+91 98765 43210"
          hint="Used for direct WhatsApp payment confirmation pings."
        />

        <AppInput
          id="reg-password"
          v-model="password"
          label="Password"
          type="password"
          placeholder="Minimum 8 characters"
          autocomplete="new-password"
          required
        />

        <AppButton type="submit" full-width :loading="loading">
          <UserPlus class="h-4 w-4" />
          Create Account
        </AppButton>
      </form>

      <template #footer>
        <p class="text-center text-xs text-slate-400">
          Already have an account?
          <NuxtLink
            :to="{ path: '/login', query: route.query }"
            class="font-semibold text-brand-400 hover:underline"
          >
            Sign in
          </NuxtLink>
        </p>
      </template>
    </AppCard>
  </div>
</template>
