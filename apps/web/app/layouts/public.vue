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
    <footer class="mt-auto border-t border-emerald-950/10 bg-white/70 py-4 text-center text-[11px] text-slate-500 backdrop-blur-md dark:border-slate-800/80 dark:bg-surface-950/70 dark:text-slate-500">
      © {{ currentYear }} RacketPalHub • <span class="text-emerald-700/80 dark:text-brand-400/80">racketpalhub.com</span>
    </footer>
  </div>
</template>
