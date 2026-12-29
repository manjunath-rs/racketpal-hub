<template>
  <div class="court-bg-layer" aria-hidden="true">
    <!-- Desktop / Tablet: Horizontal regulation badminton court cleanly framed between header & footer -->
    <svg
      class="hidden h-full w-full md:block"
      viewBox="0 0 1440 740"
      preserveAspectRatio="none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <!-- Playing court mat surface -->
      <rect
        x="48"
        y="32"
        width="1344"
        height="676"
        rx="4"
        class="fill-emerald-700/[0.015] dark:fill-emerald-500/[0.01]"
      />

      <!-- Subtle vertical center net shadow band -->
      <rect
        x="704"
        y="32"
        width="32"
        height="676"
        class="fill-emerald-950/[0.008] dark:fill-black/[0.03]"
      />

      <!-- Crisp white regulation court markings (horizontal orientation) -->
      <g
        class="stroke-white/[0.12] dark:stroke-white/[0.022]"
        stroke-width="7"
        vector-effect="non-scaling-stroke"
        stroke-linecap="square"
      >
        <!-- Outer doubles boundary -->
        <rect x="48" y="32" width="1344" height="676" vector-effect="non-scaling-stroke" />

        <!-- Singles sidelines (top & bottom horizontal alleys) -->
        <line x1="48" y1="88" x2="1392" y2="88" vector-effect="non-scaling-stroke" />
        <line x1="48" y1="652" x2="1392" y2="652" vector-effect="non-scaling-stroke" />

        <!-- Doubles long service lines (left & right back alleys) -->
        <line x1="126" y1="32" x2="126" y2="708" vector-effect="non-scaling-stroke" />
        <line x1="1314" y1="32" x2="1314" y2="708" vector-effect="non-scaling-stroke" />

        <!-- Short service lines (left & right of center net) -->
        <line x1="522" y1="32" x2="522" y2="708" vector-effect="non-scaling-stroke" />
        <line x1="918" y1="32" x2="918" y2="708" vector-effect="non-scaling-stroke" />

        <!-- Center service lines (bisecting left & right service courts) -->
        <line x1="48" y1="370" x2="522" y2="370" vector-effect="non-scaling-stroke" />
        <line x1="918" y1="370" x2="1392" y2="370" vector-effect="non-scaling-stroke" />
      </g>

      <!-- Vertical center net line & net posts -->
      <line
        x1="720"
        y1="16"
        x2="720"
        y2="724"
        class="stroke-white/[0.14] dark:stroke-white/[0.035]"
        stroke-width="5.5"
        vector-effect="non-scaling-stroke"
        stroke-dasharray="14 10"
        stroke-linecap="round"
      />
      <circle cx="720" cy="16" r="7" class="fill-white/[0.14] dark:fill-white/[0.04]" />
      <circle cx="720" cy="724" r="7" class="fill-white/[0.14] dark:fill-white/[0.04]" />
    </svg>

    <!-- Mobile: Vertical regulation badminton court (6.1m x 13.4m) -->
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
        class="fill-emerald-700/[0.015] dark:fill-emerald-500/[0.01]"
      />

      <!-- Subtle net shadow band -->
      <rect
        x="0"
        y="654"
        width="610"
        height="32"
        class="fill-emerald-950/[0.008] dark:fill-black/[0.03]"
      />

      <!-- Crisp white regulation court markings -->
      <g
        class="stroke-white/[0.12] dark:stroke-white/[0.022]"
        stroke-width="8"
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
        class="stroke-white/[0.14] dark:stroke-white/[0.035]"
        stroke-width="6.5"
        stroke-dasharray="14 10"
        stroke-linecap="round"
      />
      <circle cx="-14" cy="670" r="7.5" class="fill-white/[0.14] dark:fill-white/[0.04]" />
      <circle cx="624" cy="670" r="7.5" class="fill-white/[0.14] dark:fill-white/[0.04]" />
    </svg>
  </div>
</template>
