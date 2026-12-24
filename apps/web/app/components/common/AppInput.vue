<script setup lang="ts">
import { Eye, EyeOff } from 'lucide-vue-next'

const model = defineModel<string | number | null>({ default: '' })

const props = withDefaults(
  defineProps<{
    id?: string
    label?: string
    type?: string
    placeholder?: string
    hint?: string
    error?: string | null
    required?: boolean
    disabled?: boolean
    autocomplete?: string
    min?: number | string
    max?: number | string
    passwordToggle?: boolean
  }>(),
  {
    type: 'text',
    required: false,
    disabled: false,
    passwordToggle: true,
  },
)

const emit = defineEmits<{
  blur: [event: FocusEvent]
}>()

const showPassword = ref(false)

const showToggle = computed(() => props.type === 'password' && props.passwordToggle)
const resolvedType = computed(() =>
  showToggle.value && showPassword.value ? 'text' : props.type,
)

watch(
  () => [props.type, props.disabled] as const,
  ([nextType, isDisabled]) => {
    if (nextType !== 'password' || isDisabled) {
      showPassword.value = false
    }
  },
)
</script>

<template>
  <div class="space-y-1.5">
    <label
      v-if="label"
      :for="id"
      class="block text-xs font-medium text-slate-300"
    >
      {{ label }}
      <span v-if="required" class="text-rose-400">*</span>
    </label>

    <div class="relative">
      <input
        :id="id"
        v-model="model"
        :type="resolvedType"
        :placeholder="placeholder"
        :required="required"
        :disabled="disabled"
        :autocomplete="autocomplete"
        :min="min"
        :max="max"
        :class="[
          'min-h-11 w-full rounded-xl border bg-surface-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 transition focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
          showToggle ? 'pr-11' : '',
          error
            ? 'border-rose-500/80 focus:border-rose-400 focus:ring-rose-500/30'
            : 'border-slate-700 focus:border-brand-500 focus:ring-brand-500/25',
        ]"
        @blur="emit('blur', $event)"
      >

      <button
        v-if="showToggle"
        type="button"
        :disabled="disabled"
        :aria-label="showPassword ? 'Hide password' : 'Show password'"
        :aria-pressed="showPassword"
        class="absolute inset-y-0 right-1.5 my-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800/80 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:pointer-events-none disabled:opacity-50"
        @click="showPassword = !showPassword"
      >
        <EyeOff v-if="showPassword" class="h-4 w-4" />
        <Eye v-else class="h-4 w-4" />
      </button>
    </div>

    <p v-if="error" class="text-xs text-rose-400">
      {{ error }}
    </p>
    <p v-else-if="hint" class="text-xs text-slate-400">
      {{ hint }}
    </p>
  </div>
</template>
