<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    size?: 'sm' | 'md' | 'lg'
    showText?: boolean
  }>(),
  {
    size: 'md',
    showText: true,
  },
)

const badgeSizeClass = computed(() => {
  if (props.size === 'sm') return 'h-8 w-8 rounded-lg'
  if (props.size === 'lg') return 'h-11 w-11 rounded-2xl'
  return 'h-9 w-9 rounded-xl'
})

const iconSizeClass = computed(() => {
  if (props.size === 'sm') return 'h-5 w-5'
  if (props.size === 'lg') return 'h-7 w-7'
  return 'h-5 w-5'
})

const textSizeClass = computed(() => {
  if (props.size === 'sm') return 'text-[15px]'
  if (props.size === 'lg') return 'text-2xl'
  return 'text-lg'
})

const uid = useId()
</script>

<template>
  <span class="inline-flex items-center gap-2.5 select-none">
    <span
      :class="[
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 shadow-sm shadow-emerald-600/25 ring-1 ring-inset ring-white/25 dark:from-brand-400 dark:via-emerald-500 dark:to-teal-600 dark:shadow-brand-500/20',
        badgeSizeClass,
      ]"
    >
      <svg
        :class="['relative z-10', iconSizeClass]"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient :id="`rph-feather-${uid}`" x1="8" y1="4" x2="24" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="100%" stop-color="#d1fae5" />
          </linearGradient>
        </defs>

        <!-- Subtle court hub arc -->
        <path
          d="M5.5 23.5C8.5 26.2 12.1 27.5 16 27.5C19.9 27.5 23.5 26.2 26.5 23.5"
          stroke="#a7f3d0"
          stroke-opacity="0.7"
          stroke-width="1.6"
          stroke-linecap="round"
        />

        <!-- Shuttlecock feathers (dynamic 3-vane geometry) -->
        <path
          d="M12.6 18.8L7.4 8.2C7 7.4 7.7 6.5 8.6 6.7L14.2 17.5"
          :fill="`url(#rph-feather-${uid})`"
          fill-opacity="0.88"
        />
        <path
          d="M19.4 18.8L24.6 8.2C25 7.4 24.3 6.5 23.4 6.7L17.8 17.5"
          :fill="`url(#rph-feather-${uid})`"
          fill-opacity="0.88"
        />
        <path
          d="M14.1 18.4L13.1 5.6C13 4.8 13.7 4.2 14.5 4.2H17.5C18.3 4.2 19 4.8 18.9 5.6L17.9 18.4H14.1Z"
          fill="#ffffff"
        />

        <!-- Shuttlecock cross-stitch band -->
        <path
          d="M10.4 13.8H21.6"
          stroke="#047857"
          stroke-opacity="0.45"
          stroke-width="1.3"
          stroke-linecap="round"
        />

        <!-- Shuttlecock cork dome -->
        <path
          d="M11.6 19.2C11.6 18.5 12.1 18 12.8 18H19.2C19.9 18 20.4 18.5 20.4 19.2V19.6C20.4 22.1 18.4 24.1 16 24.1C13.6 24.1 11.6 22.1 11.6 19.6V19.2Z"
          fill="#ffffff"
        />
        <!-- Emerald collar stripe on cork -->
        <rect x="12.1" y="18.3" width="7.8" height="1.5" rx="0.75" fill="#059669" />
      </svg>
    </span>

    <span
      v-if="showText"
      :class="['font-logo inline-flex items-center gap-1 font-extrabold italic tracking-tight text-slate-900 dark:text-white leading-none', textSizeClass]"
    >
      <span>Racket<span class="text-emerald-600 dark:text-brand-400">Pal</span></span>
      <span
        class="inline-flex -skew-x-10 items-center rounded-md bg-gradient-to-r from-emerald-600 to-teal-500 px-1.5 py-0.5 text-[0.62em] font-black not-italic uppercase tracking-widest text-white shadow-xs shadow-emerald-600/25 dark:from-brand-400 dark:to-teal-300 dark:text-slate-950"
      >
        Hub
      </span>
    </span>
  </span>
</template>
