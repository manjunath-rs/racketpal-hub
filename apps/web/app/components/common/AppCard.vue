<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    padded?: boolean
  }>(),
  {
    padded: true,
  },
)
</script>

<template>
  <section
    class="rounded-2xl border border-emerald-950/10 bg-white/88 shadow-sm shadow-emerald-950/5 backdrop-blur-md transition-colors dark:border-slate-800/90 dark:bg-surface-900/78 dark:shadow-lg dark:shadow-black/20"
  >
    <header
      v-if="title || subtitle || $slots.actions"
      class="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-950/8 px-5 py-4 dark:border-slate-800/80"
    >
      <div>
        <h2 v-if="title" class="text-base font-semibold text-slate-900 dark:text-white">
          {{ title }}
        </h2>
        <p v-if="subtitle" class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {{ subtitle }}
        </p>
      </div>
      <div v-if="$slots.actions" class="flex items-center gap-2">
        <slot name="actions" />
      </div>
    </header>

    <div :class="padded ? 'p-5' : ''">
      <slot />
    </div>

    <footer
      v-if="$slots.footer"
      class="border-t border-emerald-950/8 px-5 py-3.5 dark:border-slate-800/80"
    >
      <slot name="footer" />
    </footer>
  </section>
</template>
