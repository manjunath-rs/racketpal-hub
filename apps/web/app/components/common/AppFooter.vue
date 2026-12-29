<script setup lang="ts">
const currentYear = new Date().getFullYear()
</script>

<template>
  <footer class="mt-auto bg-transparent">
    <!-- Luminous fading emerald hairline divider -->
    <div
      class="mx-auto h-px max-w-4xl bg-gradient-to-r from-transparent via-emerald-600/35 to-transparent dark:via-brand-400/30"
      aria-hidden="true"
    />
    <div
      class="mx-auto flex h-12 max-w-4xl items-center justify-between gap-4 px-4 text-xs text-slate-600 dark:text-slate-400"
    >
      <p>© {{ currentYear }} RacketPalHub</p>
      <p class="font-medium text-emerald-700/90 dark:text-brand-400/90">
        racketpalhub.com
      </p>
    </div>
  </footer>
</template>
