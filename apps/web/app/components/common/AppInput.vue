<script setup lang="ts">
const model = defineModel<string | number | null>({ default: '' })

withDefaults(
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
  }>(),
  {
    type: 'text',
    required: false,
    disabled: false,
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

    <input
      :id="id"
      v-model="model"
      :type="type"
      :placeholder="placeholder"
      :required="required"
      :disabled="disabled"
      :autocomplete="autocomplete"
      :min="min"
      :max="max"
      :class="[
        'min-h-11 w-full rounded-xl border bg-surface-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 transition focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
        error
          ? 'border-rose-500/80 focus:border-rose-400 focus:ring-rose-500/30'
          : 'border-slate-700 focus:border-brand-500 focus:ring-brand-500/25',
      ]"
    >

    <p v-if="error" class="text-xs text-rose-400">
      {{ error }}
    </p>
    <p v-else-if="hint" class="text-xs text-slate-400">
      {{ hint }}
    </p>
  </div>
</template>
