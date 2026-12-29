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
  if (props.size === 'sm') return 'h-8 w-8 rounded-[5px]'
  if (props.size === 'lg') return 'h-12 w-12 rounded-lg'
  return 'h-9 w-9 rounded-md'
})

const iconSizeClass = computed(() => {
  if (props.size === 'sm') return 'h-8 w-8'
  if (props.size === 'lg') return 'h-12 w-12'
  return 'h-9 w-9'
})

const textSizeClass = computed(() => {
  if (props.size === 'sm') return 'text-[15px]'
  if (props.size === 'lg') return 'text-2xl'
  return 'text-lg'
})

const uid = useId()
</script>

<template>
  <span class="group inline-flex items-center gap-2.5 select-none">
    <span
      :class="[
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden shadow-md shadow-emerald-700/25 ring-1 ring-emerald-400/40 transition-transform duration-200 group-hover:scale-105 dark:shadow-emerald-500/20 dark:ring-brand-400/35',
        badgeSizeClass,
      ]"
    >
      <svg
        :class="['block', iconSizeClass]"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient :id="`rph-bg-${uid}`" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#065f46" />
            <stop offset="55%" stop-color="#059669" />
            <stop offset="100%" stop-color="#0f766e" />
          </linearGradient>
          <radialGradient :id="`rph-glow-${uid}`" cx="28" cy="10" r="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#6ee7b7" stop-opacity="0.45" />
            <stop offset="100%" stop-color="#10b981" stop-opacity="0" />
          </radialGradient>
          <linearGradient :id="`rph-arc-${uid}`" x1="21" y1="33" x2="35" y2="19" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#a7f3d0" stop-opacity="0.15" />
            <stop offset="60%" stop-color="#6ee7b7" />
            <stop offset="100%" stop-color="#ffffff" />
          </linearGradient>
          <clipPath :id="`rph-head-${uid}`">
            <ellipse cx="20" cy="14" rx="6.2" ry="8.1" />
          </clipPath>
        </defs>

        <!-- Athletic emerald-teal backdrop + top-right spotlight -->
        <rect width="40" height="40" :fill="`url(#rph-bg-${uid})`" />
        <rect width="40" height="40" :fill="`url(#rph-glow-${uid})`" />

        <!-- Subtle court-corner sheen -->
        <path
          d="M0 29L29 0H40L0 40V29Z"
          fill="#ffffff"
          fill-opacity="0.06"
        />

        <!-- Dynamic tilted badminton racket -->
        <g transform="rotate(38 20 21)">
          <!-- Strung mesh clipped inside head -->
          <g :clip-path="`url(#rph-head-${uid})`" stroke="#a7f3d0" stroke-opacity="0.6" stroke-width="0.9">
            <line x1="17.2" y1="5" x2="17.2" y2="23" />
            <line x1="20" y1="5" x2="20" y2="23" />
            <line x1="22.8" y1="5" x2="22.8" y2="23" />
            <line x1="13" y1="10.2" x2="27" y2="10.2" />
            <line x1="13" y1="14" x2="27" y2="14" />
            <line x1="13" y1="17.8" x2="27" y2="17.8" />
          </g>

          <!-- Racket rim -->
          <ellipse
            cx="20"
            cy="14"
            rx="6.8"
            ry="8.7"
            stroke="#ffffff"
            stroke-width="2.2"
          />

          <!-- Throat & shaft -->
          <path
            d="M17.8 22.3L20 25.4L22.2 22.3"
            stroke="#ffffff"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <line
            x1="20"
            y1="25.2"
            x2="20"
            y2="30.6"
            stroke="#ffffff"
            stroke-width="2"
            stroke-linecap="round"
          />

          <!-- Grip handle -->
          <line
            x1="20"
            y1="30.8"
            x2="20"
            y2="35.6"
            stroke="#6ee7b7"
            stroke-width="3.6"
            stroke-linecap="round"
          />
          <line
            x1="18.7"
            y1="32.4"
            x2="21.3"
            y2="31.7"
            stroke="#065f46"
            stroke-width="0.9"
            stroke-linecap="round"
          />
          <line
            x1="18.7"
            y1="34.4"
            x2="21.3"
            y2="33.7"
            stroke="#065f46"
            stroke-width="0.9"
            stroke-linecap="round"
          />
        </g>

        <!-- High-speed shuttlecock launching from top-left -->
        <g transform="translate(10.8 11.8) rotate(-42)">
          <!-- Feathers -->
          <path d="M-4.2 -5.5L-1.4 0.5H1.4L4.2 -5.5L1.8 -4.4L0 -6.2L-1.8 -4.4L-4.2 -5.5Z" fill="#ecfdf5" />
          <!-- Cork tip -->
          <path d="M-2.2 0.8H2.2V1.6C2.2 2.9 1.2 3.9 0 3.9C-1.2 3.9 -2.2 2.9 -2.2 1.6V0.8Z" fill="#fde68a" />
          <rect x="-2.1" y="0.4" width="4.2" height="1" rx="0.5" fill="#10b981" />
        </g>

        <!-- Kinetic smash arc bottom-right -->
        <path
          d="M21.5 33.2C27.5 32.5 32.5 27.6 33.4 21.5"
          :stroke="`url(#rph-arc-${uid})`"
          stroke-width="2"
          stroke-linecap="round"
        />
        <circle cx="33.5" cy="18.6" r="1.25" fill="#ffffff" />
      </svg>
    </span>

    <span
      v-if="showText"
      :class="['font-logo inline-flex items-center gap-1 font-extrabold italic tracking-tight text-slate-900 dark:text-white leading-none', textSizeClass]"
    >
      <span>Racket<span class="text-emerald-600 dark:text-brand-400">Pal</span></span>
      <span
        class="inline-flex -skew-x-10 items-center rounded-[4px] bg-gradient-to-r from-emerald-600 to-teal-500 px-1.5 py-0.5 text-[0.62em] font-black not-italic uppercase tracking-widest text-white shadow-xs shadow-emerald-600/25 dark:from-brand-400 dark:to-teal-300 dark:text-slate-950"
      >
        Hub
      </span>
    </span>
  </span>
</template>
