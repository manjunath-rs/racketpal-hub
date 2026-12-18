<script setup lang="ts">
export interface SelectOption {
  label: string
  value: string | number
}

const model = defineModel<string | number | null>({ default: '' })

withDefaults(
  defineProps<{
    id?: string
    label?: string
    options: readonly SelectOption[]
    placeholder?: string
    hint?: string
    error?: string | null
    required?: boolean
    disabled?: boolean
  }>(),
  {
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

    <select
      :id="id"
      v-model="model"
      :required="required"
      :disabled="disabled"
      :class="[
        'min-h-11 w-full rounded-xl border bg-surface-950 px-3.5 py-2.5 text-sm text-white transition focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
        error
          ? 'border-rose-500/80 focus:border-rose-400 focus:ring-rose-500/30'
          : 'border-slate-700 focus:border-brand-500 focus:ring-brand-500/25',
      ]"
    >
      <option v-if="placeholder" value="" disabled>
        {{ placeholder }}
      </option>
      <option v-for="opt in options" :key="String(opt.value)" :value="opt.value">
        {{ opt.label }}
      </option>
    </select>

    <p v-if="error" class="text-xs text-rose-400">
      {{ error }}
    </p>
    <p v-else-if="hint" class="text-xs text-slate-400">
      {{ hint }}
    </p>
  </div>
</template>
