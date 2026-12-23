<script setup lang="ts">
import { LogIn } from 'lucide-vue-next'

definePageMeta({ layout: 'public' })

const route = useRoute()
const { login } = useAuth()
const { extractApiError } = useApi()

const email = ref('')
const password = ref('')
const loading = ref(false)
const errorMessage = ref<string | null>(null)
const isDev = import.meta.dev

const demoUsers = [
  { label: 'Rahul (Admin)', email: 'rahul@racketpal.test' },
  { label: 'Priya (Player)', email: 'priya@racketpal.test' },
  { label: 'Deepak (Player • Waitlist)', email: 'deepak@racketpal.test' },
] as const

function fillDemoUser(demoEmail: string) {
  email.value = demoEmail
  password.value = 'Password123!'
}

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
    await login({ email: email.value, password: password.value })
    await navigateTo(safeRedirectPath(route.query.redirect))
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Invalid email or password')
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
        Welcome back
      </h1>
      <p class="mt-1 text-sm text-slate-400">
        Sign in to manage your badminton sessions, saved courts, and player status.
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
          id="login-email"
          v-model="email"
          label="Email"
          type="email"
          placeholder="you@example.com"
          autocomplete="email"
          required
        />

        <AppInput
          id="login-password"
          v-model="password"
          label="Password"
          type="password"
          placeholder="••••••••"
          autocomplete="current-password"
          required
        />

        <AppButton type="submit" full-width :loading="loading">
          <LogIn class="h-4 w-4" />
          Sign In
        </AppButton>
      </form>

      <template #footer>
        <p class="text-center text-xs text-slate-400">
          New to RacketPal?
          <NuxtLink
            :to="{ path: '/register', query: route.query }"
            class="font-semibold text-brand-400 hover:underline"
          >
            Create an account
          </NuxtLink>
        </p>
      </template>
    </AppCard>

    <AppCard
      v-if="isDev"
      title="Dev Quick-Fill Test Users"
      subtitle="Run `npm run db:seed` once, then click any test account (password: Password123!)."
    >
      <div class="flex flex-wrap gap-2">
        <AppButton
          v-for="u in demoUsers"
          :key="u.email"
          variant="secondary"
          size="sm"
          @click="fillDemoUser(u.email)"
        >
          {{ u.label }}
        </AppButton>
      </div>
    </AppCard>
  </div>
</template>
