<script setup lang="ts">
import { X } from 'lucide-vue-next'

const open = defineModel<boolean>({ default: false })

withDefaults(
  defineProps<{
    title: string
    subtitle?: string
  }>(),
  {},
)

function close() {
  open.value = false
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    close()
  }
}

watch(open, (isOpen) => {
  if (!import.meta.client) return
  if (isOpen) {
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeydown)
  } else {
    document.body.style.overflow = ''
    window.removeEventListener('keydown', handleKeydown)
  }
})

onBeforeUnmount(() => {
  if (!import.meta.client) return
  document.body.style.overflow = ''
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      @click.self="close"
    >
      <div
        class="max-h-[90vh] w-full overflow-y-auto rounded-t-3xl border border-slate-800 bg-surface-900 shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div class="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-800 bg-surface-900/95 px-5 py-4 backdrop-blur">
          <div>
            <h3 class="text-base font-semibold text-white">
              {{ title }}
            </h3>
            <p v-if="subtitle" class="mt-0.5 text-xs text-slate-400">
              {{ subtitle }}
            </p>
          </div>
          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Close modal"
            @click="close"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="p-5">
          <slot />
        </div>

        <div v-if="$slots.footer" class="border-t border-slate-800 px-5 py-4">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
