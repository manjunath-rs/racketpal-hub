<template>
  <div class="min-h-screen bg-slate-950 text-slate-100">
    <header class="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
      <div class="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
        <NuxtLink to="/" class="flex items-center gap-2 font-semibold tracking-tight text-white">
          <span
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
          >
            🏸
          </span>
          <span>RacketPal</span>
        </NuxtLink>
        <span class="rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-slate-400 ring-1 ring-slate-800">
          Phase 1 Ready
        </span>
      </div>
    </header>

    <main class="mx-auto max-w-4xl px-4 py-6">
      <slot />
    </main>
  </div>
</template>
