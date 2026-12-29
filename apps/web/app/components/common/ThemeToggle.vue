<script setup lang="ts">
import { Moon, Sun } from 'lucide-vue-next'

const { isDark, toggleTheme } = useTheme()
</script>

<template>
  <button
    type="button"
    class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-900/12 bg-white/65 text-slate-700 shadow-2xs backdrop-blur-sm transition hover:border-emerald-600/35 hover:bg-white/90 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 dark:border-emerald-400/15 dark:bg-emerald-950/50 dark:text-slate-200 dark:shadow-none dark:hover:border-brand-400/40 dark:hover:bg-emerald-900/50 dark:hover:text-brand-300"
    :aria-label="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
    :title="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
    @click="toggleTheme"
  >
    <Sun v-if="isDark" class="h-4 w-4" />
    <Moon v-else class="h-4 w-4" />
  </button>
</template>
