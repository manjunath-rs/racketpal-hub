<script setup lang="ts">
import { Check, ChevronDown } from 'lucide-vue-next'

export interface SelectOption {
  label: string
  value: string | number
}

const model = defineModel<string | number | null>({ default: '' })

const props = withDefaults(
  defineProps<{
    id?: string
    label?: string
    ariaLabel?: string
    options: readonly SelectOption[]
    placeholder?: string
    hint?: string
    error?: string | null
    required?: boolean
    disabled?: boolean
    size?: 'xs' | 'sm' | 'md'
  }>(),
  {
    required: false,
    disabled: false,
    size: 'md',
  },
)

const triggerRef = ref<HTMLButtonElement | null>(null)
const menuRef = ref<HTMLDivElement | null>(null)
const isOpen = ref(false)
const highlightedIndex = ref(-1)
const menuStyle = ref<Record<string, string>>({})

const selectedOption = computed(
  () => props.options.find((opt) => String(opt.value) === String(model.value ?? '')) ?? null,
)

const displayText = computed(() => {
  if (selectedOption.value) return selectedOption.value.label
  return props.placeholder || 'Select an option'
})

const isPlaceholder = computed(
  () => !selectedOption.value || selectedOption.value.value === '',
)

const triggerSizeClasses = computed(() => {
  if (props.size === 'xs') return 'min-h-8 rounded-lg py-1 pl-2.5 pr-8 text-xs'
  if (props.size === 'sm') return 'min-h-9 rounded-xl py-1.5 pl-3 pr-8 text-xs'
  return 'min-h-11 rounded-xl py-2.5 pl-3.5 pr-10 text-sm'
})

const iconClasses = computed(() => {
  if (props.size === 'md') return 'right-3 h-4 w-4'
  return 'right-2.5 h-3.5 w-3.5'
})

function updateMenuPosition() {
  if (!triggerRef.value || !import.meta.client) return
  const rect = triggerRef.value.getBoundingClientRect()
  const viewportHeight = window.innerHeight
  const viewportWidth = window.innerWidth
  const gap = 6
  const estimatedHeight = Math.min(260, props.options.length * 38 + 12)
  const spaceBelow = viewportHeight - rect.bottom - gap - 8
  const spaceAbove = rect.top - gap - 8

  const openUpward = spaceBelow < Math.min(160, estimatedHeight) && spaceAbove > spaceBelow
  const maxHeight = Math.max(120, Math.min(260, openUpward ? spaceAbove : spaceBelow))
  const minWidth = Math.max(rect.width, props.size === 'md' ? rect.width : 148)
  const left = Math.max(8, Math.min(rect.left, viewportWidth - minWidth - 8))

  if (openUpward) {
    menuStyle.value = {
      position: 'fixed',
      left: `${left}px`,
      bottom: `${viewportHeight - rect.top + gap}px`,
      minWidth: `${minWidth}px`,
      maxWidth: `${viewportWidth - 16}px`,
      maxHeight: `${maxHeight}px`,
    }
  } else {
    menuStyle.value = {
      position: 'fixed',
      left: `${left}px`,
      top: `${rect.bottom + gap}px`,
      minWidth: `${minWidth}px`,
      maxWidth: `${viewportWidth - 16}px`,
      maxHeight: `${maxHeight}px`,
    }
  }
}

function openMenu() {
  if (props.disabled) return
  isOpen.value = true
  const currentIdx = props.options.findIndex(
    (opt) => String(opt.value) === String(model.value ?? ''),
  )
  highlightedIndex.value = currentIdx >= 0 ? currentIdx : 0
  nextTick(() => updateMenuPosition())
}

function closeMenu() {
  isOpen.value = false
  highlightedIndex.value = -1
}

function toggleMenu() {
  if (isOpen.value) {
    closeMenu()
  } else {
    openMenu()
  }
}

function selectOption(opt: SelectOption) {
  model.value = opt.value
  closeMenu()
  triggerRef.value?.focus()
}

function handleKeydown(event: KeyboardEvent) {
  if (props.disabled) return

  if (event.key === 'Escape') {
    if (isOpen.value) {
      event.preventDefault()
      closeMenu()
    }
    return
  }

  if (event.key === 'Tab') {
    closeMenu()
    return
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (!isOpen.value) {
      openMenu()
      return
    }
    highlightedIndex.value = (highlightedIndex.value + 1) % Math.max(1, props.options.length)
    return
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (!isOpen.value) {
      openMenu()
      return
    }
    highlightedIndex.value =
      (highlightedIndex.value - 1 + props.options.length) % Math.max(1, props.options.length)
    return
  }

  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    if (!isOpen.value) {
      openMenu()
      return
    }
    const chosen = props.options[highlightedIndex.value]
    if (chosen) {
      selectOption(chosen)
    }
  }
}

function handleOutsidePointerDown(event: PointerEvent) {
  if (!isOpen.value) return
  const target = event.target as Node | null
  if (
    target &&
    (triggerRef.value?.contains(target) || menuRef.value?.contains(target))
  ) {
    return
  }
  closeMenu()
}

function handleWindowReposition() {
  if (isOpen.value) {
    updateMenuPosition()
  }
}

watch(isOpen, (open) => {
  if (!import.meta.client) return
  if (open) {
    document.addEventListener('pointerdown', handleOutsidePointerDown, true)
    window.addEventListener('resize', handleWindowReposition)
    window.addEventListener('scroll', handleWindowReposition, true)
  } else {
    document.removeEventListener('pointerdown', handleOutsidePointerDown, true)
    window.removeEventListener('resize', handleWindowReposition)
    window.removeEventListener('scroll', handleWindowReposition, true)
  }
})

watch(
  () => props.disabled,
  (isDisabled) => {
    if (isDisabled && isOpen.value) {
      closeMenu()
    }
  },
)

onBeforeUnmount(() => {
  if (!import.meta.client) return
  document.removeEventListener('pointerdown', handleOutsidePointerDown, true)
  window.removeEventListener('resize', handleWindowReposition)
  window.removeEventListener('scroll', handleWindowReposition, true)
})
</script>

<template>
  <div class="space-y-1.5">
    <label
      v-if="label"
      :for="id"
      class="block text-xs font-medium text-slate-700 dark:text-slate-300"
    >
      {{ label }}
      <span v-if="required" class="text-rose-500 dark:text-rose-400">*</span>
    </label>

    <div class="relative">
      <input
        v-if="required"
        tabindex="-1"
        aria-hidden="true"
        :value="model ?? ''"
        required
        class="pointer-events-none absolute inset-0 h-full w-full opacity-0"
      >

      <button
        :id="id"
        ref="triggerRef"
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        :aria-expanded="isOpen"
        :aria-label="ariaLabel"
        :disabled="disabled"
        :class="[
          'flex w-full cursor-pointer items-center justify-between border bg-white text-left font-medium transition focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-surface-950',
          triggerSizeClasses,
          isPlaceholder ? 'text-slate-400' : 'text-slate-900 dark:text-white',
          error
            ? 'border-rose-500/80 focus:border-rose-500 focus:ring-rose-500/25 dark:focus:border-rose-400 dark:focus:ring-rose-500/30'
            : isOpen
              ? 'border-emerald-600 ring-2 ring-emerald-500/20 dark:border-brand-500 dark:ring-brand-500/25'
              : 'border-slate-300 hover:border-slate-400 focus:border-emerald-600 focus:ring-emerald-500/20 dark:border-slate-700 dark:hover:border-slate-600 dark:focus:border-brand-500 dark:focus:ring-brand-500/25',
        ]"
        @click="toggleMenu"
        @keydown="handleKeydown"
      >
        <span class="truncate">{{ displayText }}</span>
        <ChevronDown
          :class="[
            'pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 transition-transform duration-150',
            iconClasses,
            isOpen ? 'rotate-180 text-emerald-600 dark:text-brand-400' : '',
          ]"
          aria-hidden="true"
        />
      </button>
    </div>

    <Teleport to="body">
      <div
        v-if="isOpen"
        ref="menuRef"
        role="listbox"
        :style="menuStyle"
        class="z-[60] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/15 dark:border-slate-700/90 dark:bg-surface-900 dark:shadow-2xl dark:shadow-black/70"
      >
        <button
          v-for="(opt, idx) in options"
          :key="String(opt.value)"
          type="button"
          role="option"
          :aria-selected="String(opt.value) === String(model ?? '')"
          :class="[
            'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition',
            size === 'md' ? 'text-sm' : 'text-xs',
            String(opt.value) === String(model ?? '')
              ? 'bg-emerald-500/15 font-semibold text-emerald-700 dark:bg-brand-500/15 dark:text-brand-300'
              : idx === highlightedIndex
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800/80 dark:hover:text-white',
          ]"
          @mouseenter="highlightedIndex = idx"
          @click="selectOption(opt)"
        >
          <span class="truncate">{{ opt.label }}</span>
          <Check
            v-if="String(opt.value) === String(model ?? '')"
            class="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-brand-400"
          />
        </button>
      </div>
    </Teleport>

    <p v-if="error" class="text-xs text-rose-600 dark:text-rose-400">
      {{ error }}
    </p>
    <p v-else-if="hint" class="text-xs text-slate-500 dark:text-slate-400">
      {{ hint }}
    </p>
  </div>
</template>
