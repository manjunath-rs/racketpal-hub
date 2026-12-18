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
    'bg-brand-500 text-slate-950 font-semibold hover:bg-brand-400 focus-visible:ring-brand-400',
  secondary:
    'bg-surface-800 text-slate-100 border border-slate-700 hover:border-slate-500 hover:bg-slate-800 focus-visible:ring-slate-400',
  danger: 'bg-rose-500/90 text-white font-semibold hover:bg-rose-500 focus-visible:ring-rose-400',
  ghost: 'bg-transparent text-slate-300 hover:bg-slate-800/70 hover:text-white focus-visible:ring-slate-400',
  whatsapp:
    'bg-whatsapp text-slate-950 font-semibold hover:bg-whatsapp-hover focus-visible:ring-whatsapp',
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
      'inline-flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-950 disabled:cursor-not-allowed disabled:opacity-50',
      variantClasses[props.variant],
      sizeClasses[props.size],
      props.fullWidth ? 'w-full' : '',
    ]"
  >
    <Loader2 v-if="props.loading" class="h-4 w-4 animate-spin" />
    <slot />
  </button>
</template>
