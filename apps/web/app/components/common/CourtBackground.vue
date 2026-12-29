<template>
  <div class="court-bg-layer" aria-hidden="true">
    <!-- Desktop / Tablet: Full regulation horizontal badminton court (13.4m x 6.1m) -->
    <svg
      class="hidden h-full w-full md:block"
      viewBox="-60 -50 1460 710"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <!-- Playing court mat surface (richer court green so white lines stand out) -->
      <rect
        x="0"
        y="0"
        width="1340"
        height="610"
        rx="4"
        class="fill-emerald-700/[0.11] dark:fill-emerald-500/[0.08]"
      />

      <!-- Subtle center net shadow band -->
      <rect
        x="654"
        y="0"
        width="32"
        height="610"
        class="fill-emerald-950/[0.06] dark:fill-black/[0.22]"
      />

      <!-- Crisp white regulation court lines (~40mm scale) -->
      <g
        class="stroke-white/[0.78] dark:stroke-white/[0.18]"
        stroke-width="4.6"
        stroke-linecap="square"
      >
        <!-- Outer doubles boundary -->
        <rect x="0" y="0" width="1340" height="610" />

        <!-- Singles sidelines (inset 0.46m from top & bottom) -->
        <line x1="0" y1="46" x2="1340" y2="46" />
        <line x1="0" y1="564" x2="1340" y2="564" />

        <!-- Doubles long service lines (inset 0.76m from baselines) -->
        <line x1="76" y1="0" x2="76" y2="610" />
        <line x1="1264" y1="0" x2="1264" y2="610" />

        <!-- Short service lines (1.98m each side of net) -->
        <line x1="472" y1="0" x2="472" y2="610" />
        <line x1="868" y1="0" x2="868" y2="610" />

        <!-- Center service lines (bisecting service courts, stopping at short service lines) -->
        <line x1="0" y1="305" x2="472" y2="305" />
        <line x1="868" y1="305" x2="1340" y2="305" />
      </g>

      <!-- Center net line & net posts -->
      <line
        x1="670"
        y1="-14"
        x2="670"
        y2="624"
        class="stroke-white/[0.86] dark:stroke-white/[0.28]"
        stroke-width="4"
        stroke-dasharray="10 8"
        stroke-linecap="round"
      />
      <circle cx="670" cy="-14" r="5.5" class="fill-white/85 dark:fill-white/35" />
      <circle cx="670" cy="624" r="5.5" class="fill-white/85 dark:fill-white/35" />
    </svg>

    <!-- Mobile: Full regulation vertical badminton court (6.1m x 13.4m) -->
    <svg
      class="block h-full w-full md:hidden"
      viewBox="-45 -50 700 1440"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <!-- Playing court mat surface -->
      <rect
        x="0"
        y="0"
        width="610"
        height="1340"
        rx="4"
        class="fill-emerald-700/[0.11] dark:fill-emerald-500/[0.08]"
      />

      <!-- Subtle net shadow band -->
      <rect
        x="0"
        y="654"
        width="610"
        height="32"
        class="fill-emerald-950/[0.06] dark:fill-black/[0.22]"
      />

      <!-- Crisp white regulation court lines (~40mm scale) -->
      <g
        class="stroke-white/[0.78] dark:stroke-white/[0.18]"
        stroke-width="4.6"
        stroke-linecap="square"
      >
        <!-- Outer doubles boundary -->
        <rect x="0" y="0" width="610" height="1340" />

        <!-- Singles sidelines -->
        <line x1="46" y1="0" x2="46" y2="1340" />
        <line x1="564" y1="0" x2="564" y2="1340" />

        <!-- Doubles long service lines -->
        <line x1="0" y1="76" x2="610" y2="76" />
        <line x1="0" y1="1264" x2="610" y2="1264" />

        <!-- Short service lines -->
        <line x1="0" y1="472" x2="610" y2="472" />
        <line x1="0" y1="868" x2="610" y2="868" />

        <!-- Center service lines -->
        <line x1="305" y1="0" x2="305" y2="472" />
        <line x1="305" y1="868" x2="305" y2="1340" />
      </g>

      <!-- Center net line & net posts -->
      <line
        x1="-14"
        y1="670"
        x2="624"
        y2="670"
        class="stroke-white/[0.86] dark:stroke-white/[0.28]"
        stroke-width="4"
        stroke-dasharray="10 8"
        stroke-linecap="round"
      />
      <circle cx="-14" cy="670" r="5.5" class="fill-white/85 dark:fill-white/35" />
      <circle cx="624" cy="670" r="5.5" class="fill-white/85 dark:fill-white/35" />
    </svg>
  </div>
</template>
