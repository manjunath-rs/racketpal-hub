<script setup lang="ts">
interface HealthResponse {
  status: string
  service: string
  version: string
  db: 'up' | 'down' | 'skipped'
  timestamp: string
}

const { baseURL, request } = useApi()
const { format } = useMoney()

const { data: health, status, refresh } = await useAsyncData<HealthResponse | null>(
  'api-health',
  async () => {
    try {
      return await request<HealthResponse>('/health')
    } catch {
      return null
    }
  },
  { server: false },
)

const features = [
  {
    title: 'Saved Courts & Multi-Court Expansion',
    body: 'Save your favorite badminton courts with Google Maps links & hourly rates. Add an extra court mid-week when the waitlist fills up.',
  },
  {
    title: 'Fixed Cap & Automatic FIFO Waitlist',
    body: 'Lock exact player limits per court. Extra friends queue automatically and get instant notifications when a spot opens.',
  },
  {
    title: 'Flexible Splits & Custom Adjustments',
    body: `Split court + shuttle fees equally or set fixed fees like ${format(20000)}, with custom discounts for shuttle contributors or guest fees.`,
  },
  {
    title: 'Manual Payment Proof & One-Tap Approval',
    body: 'Friends pay via UPI/bank/cash, click "I Paid" with receipt screenshot & Ref ID, and organizers approve or reject in one tap.',
  },
]
</script>

<template>
  <div class="space-y-6">
    <section class="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Express 5 API + Nuxt 4 Web
          </p>
          <h1 class="mt-1 text-2xl font-bold text-white sm:text-3xl">
            Organize badminton games without the group-chat chaos.
          </h1>
        </div>
        <button
          type="button"
          class="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-white"
          @click="() => refresh()"
        >
          Check API Health
        </button>
      </div>

      <div class="mt-5 flex flex-wrap items-center gap-3 text-xs">
        <span class="rounded-lg bg-slate-950 px-3 py-1.5 font-mono text-slate-400">
          API: {{ baseURL }}
        </span>
        <span
          v-if="health?.status === 'ok'"
          class="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1.5 font-medium text-emerald-300 ring-1 ring-emerald-500/30"
        >
          <span class="h-2 w-2 rounded-full bg-emerald-400" />
          API Online • DB: {{ health.db }}
        </span>
        <span
          v-else-if="status === 'pending'"
          class="rounded-lg bg-amber-500/15 px-3 py-1.5 font-medium text-amber-300"
        >
          Checking API...
        </span>
        <span
          v-else
          class="rounded-lg bg-rose-500/15 px-3 py-1.5 font-medium text-rose-300 ring-1 ring-rose-500/30"
        >
          API Offline (start with npm run dev:api)
        </span>
      </div>
    </section>

    <section class="grid gap-4 sm:grid-cols-2">
      <article
        v-for="item in features"
        :key="item.title"
        class="rounded-2xl border border-slate-800 bg-slate-900/40 p-5"
      >
        <h2 class="text-base font-semibold text-white">
          {{ item.title }}
        </h2>
        <p class="mt-2 text-sm leading-relaxed text-slate-400">
          {{ item.body }}
        </p>
      </article>
    </section>
  </div>
</template>
