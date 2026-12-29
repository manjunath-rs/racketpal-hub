<script setup lang="ts">
const { isAuthenticated, isAdmin } = useAuth()
const { openLogin, openRegister } = useLoginModal()

const currentYear = new Date().getFullYear()
</script>

<template>
  <footer
    class="mt-auto border-t border-emerald-950/10 bg-white/75 backdrop-blur-md dark:border-slate-800/80 dark:bg-surface-950/75"
  >
    <div class="mx-auto max-w-4xl px-4 py-6">
      <div class="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div class="space-y-1.5">
          <NuxtLink to="/" class="inline-flex transition-opacity hover:opacity-90">
            <AppLogo size="sm" />
          </NuxtLink>
          <p class="max-w-sm text-xs text-slate-500 dark:text-slate-400">
            Schedule badminton sessions, automate FIFO waitlists, and track court payments in one place.
          </p>
        </div>

        <nav class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium" aria-label="Footer navigation">
          <template v-if="isAuthenticated">
            <NuxtLink
              to="/"
              class="text-slate-600 transition hover:text-emerald-700 dark:text-slate-400 dark:hover:text-brand-300"
            >
              Home
            </NuxtLink>
            <NuxtLink
              v-if="isAdmin"
              to="/users"
              class="text-slate-600 transition hover:text-emerald-700 dark:text-slate-400 dark:hover:text-brand-300"
            >
              Users
            </NuxtLink>
            <NuxtLink
              to="/courts"
              class="text-slate-600 transition hover:text-emerald-700 dark:text-slate-400 dark:hover:text-brand-300"
            >
              Courts
            </NuxtLink>
            <NuxtLink
              to="/profile"
              class="text-slate-600 transition hover:text-emerald-700 dark:text-slate-400 dark:hover:text-brand-300"
            >
              Profile
            </NuxtLink>
          </template>
          <template v-else>
            <button
              type="button"
              class="text-slate-600 transition hover:text-emerald-700 dark:text-slate-400 dark:hover:text-brand-300"
              @click="openLogin()"
            >
              Sign In
            </button>
            <button
              type="button"
              class="text-slate-600 transition hover:text-emerald-700 dark:text-slate-400 dark:hover:text-brand-300"
              @click="openRegister()"
            >
              Create Account
            </button>
          </template>
        </nav>
      </div>

      <div
        class="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-950/8 pt-4 text-[11px] text-slate-500 dark:border-slate-800/80 dark:text-slate-500"
      >
        <p>© {{ currentYear }} RacketPalHub. All rights reserved.</p>
        <p class="font-medium text-emerald-700/80 dark:text-brand-400/80">
          racketpalhub.com
        </p>
      </div>
    </div>
  </footer>
</template>
