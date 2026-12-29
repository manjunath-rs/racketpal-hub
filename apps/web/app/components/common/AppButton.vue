<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next'

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'whatsapp'
type ButtonSize = 'sm' | 'md' | 'lg'

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariant
    size?: ButtonSize
    type?: 'button' | 'submit' | 'reset'
    loading?: boolean
    disabled?: boolean
    fullWidth?: boolean
  }>(),
  {
    variant: 'primary',
    size: 'md',
    type: 'button',
    loading: false,
    disabled: false,
    fullWidth: false,
  },
)

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-emerald-600 text-white font-semibold shadow-xs shadow-emerald-600/20 hover:bg-emerald-500 focus-visible:ring-emerald-500 dark:bg-brand-500 dark:text-slate-950 dark:shadow-brand-500/15 dark:hover:bg-brand-400 dark:focus-visible:ring-brand-400',
  secondary:
    'bg-white/90 text-slate-800 border border-slate-300/90 shadow-2xs hover:border-emerald-500/50 hover:bg-emerald-50/70 focus-visible:ring-emerald-500/40 dark:bg-surface-800 dark:text-slate-100 dark:border-slate-700 dark:hover:border-slate-500 dark:hover:bg-slate-800 dark:focus-visible:ring-slate-400',
  danger:
    'bg-rose-600 text-white font-semibold shadow-xs hover:bg-rose-500 focus-visible:ring-rose-500 dark:bg-rose-500/90 dark:hover:bg-rose-500 dark:focus-visible:ring-rose-400',
  ghost:
    'bg-transparent text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 focus-visible:ring-slate-400 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white',
  whatsapp:
    'bg-whatsapp text-slate-950 font-semibold shadow-xs hover:bg-whatsapp-hover focus-visible:ring-whatsapp',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'min-h-11 px-4 py-2.5 text-sm rounded-xl gap-2',
  lg: 'min-h-12 px-5 py-3 text-base rounded-xl gap-2',
}
</script>

<template>
  <button
    :type="props.type"
    :disabled="props.disabled || props.loading"
    :class="[
      'inline-flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-surface-950 disabled:cursor-not-allowed disabled:opacity-50',
      variantClasses[props.variant],
      sizeClasses[props.size],
      props.fullWidth ? 'w-full' : '',
    ]"
  >
    <Loader2 v-if="props.loading" class="h-4 w-4 animate-spin" />
    <slot />
  </button>
</template>
