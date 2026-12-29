<script setup lang="ts">
const { fetchMe } = useAuth()
const currentYear = new Date().getFullYear()

onMounted(() => {
  void fetchMe()
})
</script>

<template>
  <div class="flex min-h-screen flex-col text-slate-900 dark:text-slate-100">
    <div class="mx-auto flex w-full max-w-xl justify-end px-4 pt-4">
      <ThemeToggle />
    </div>
    <main class="mx-auto w-full max-w-xl flex-1 px-4 pb-10 pt-4">
      <slot />
    </main>
    <footer class="mt-auto bg-transparent">
      <div
        class="mx-auto h-px max-w-xl bg-gradient-to-r from-transparent via-emerald-600/35 to-transparent dark:via-brand-400/30"
        aria-hidden="true"
      />
      <p class="py-3.5 text-center text-xs text-slate-600 dark:text-slate-400">
        © {{ currentYear }} RacketPalHub • <span class="font-medium text-emerald-700/90 dark:text-brand-400/90">racketpalhub.com</span>
      </p>
    </footer>
  </div>
</template>
