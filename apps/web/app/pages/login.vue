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

async function handleSubmit() {
  errorMessage.value = null
  loading.value = true
  try {
    await login({ email: email.value, password: password.value })
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/groups'
    await navigateTo(redirect)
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
        Sign in to manage your badminton groups, saved courts, and payments.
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
  </div>
</template>
