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
  <section class="rounded-2xl border border-slate-800/90 bg-surface-900/75 shadow-sm">
    <header
      v-if="title || subtitle || $slots.actions"
      class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 px-5 py-4"
    >
      <div>
        <h2 v-if="title" class="text-base font-semibold text-white">
          {{ title }}
        </h2>
        <p v-if="subtitle" class="mt-0.5 text-xs text-slate-400">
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
      class="border-t border-slate-800/80 px-5 py-3.5"
    >
      <slot name="footer" />
    </footer>
  </section>
</template>
