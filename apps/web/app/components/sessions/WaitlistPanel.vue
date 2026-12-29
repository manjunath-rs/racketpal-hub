<script setup lang="ts">
import { ArrowUpCircle, Clock, Plus, Sparkles } from 'lucide-vue-next'

export interface WaitlistParticipant {
  id: string
  displayName: string
  waitlistPosition: number | null
  joinedAt: string
}

const props = withDefaults(
  defineProps<{
    waitlist: readonly WaitlistParticipant[]
    maxWaitlistPlayers?: number | null
    isAdmin?: boolean
    promotingId?: string | null
  }>(),
  {
    maxWaitlistPlayers: null,
    isAdmin: false,
    promotingId: null,
  },
)

const waitlistTitle = computed(() =>
  props.maxWaitlistPlayers != null
    ? `Waitlist (${props.waitlist.length} / ${props.maxWaitlistPlayers})`
    : `Waitlist (${props.waitlist.length})`,
)

const emit = defineEmits<{
  promote: [participant: WaitlistParticipant]
  addCourt: []
}>()
</script>

<template>
  <AppCard :title="waitlistTitle" subtitle="Automatic FIFO queue — #1 is promoted first when a spot opens.">
    <div
      v-if="isAdmin && waitlist.length >= 2"
      class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 dark:border-brand-500/30 dark:bg-brand-500/10"
    >
      <div class="flex items-center gap-2.5 text-xs text-emerald-900 dark:text-brand-200">
        <Sparkles class="h-4 w-4 shrink-0 text-emerald-600 dark:text-brand-400" />
        <span>
          <strong>{{ waitlist.length }} friends on waitlist!</strong> Book another court to expand slots and promote them automatically.
        </span>
      </div>
      <AppButton size="sm" @click="emit('addCourt')">
        <Plus class="h-3.5 w-3.5" />
        Add Court & Promote
      </AppButton>
    </div>

    <div v-if="waitlist.length === 0" class="py-3 text-center text-xs text-slate-500">
      No players on the waitlist right now.
    </div>

    <ul v-else class="divide-y divide-slate-200/80 dark:divide-slate-800/80">
      <li
        v-for="item in waitlist"
        :key="item.id"
        class="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
      >
        <div class="flex items-center gap-3">
          <span
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-xs font-bold text-amber-800 ring-1 ring-amber-500/30 dark:text-amber-300"
          >
            #{{ item.waitlistPosition }}
          </span>
          <div>
            <p class="text-sm font-medium text-slate-900 dark:text-white">
              {{ item.displayName }}
            </p>
            <p class="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <Clock class="h-3 w-3" />
              Joined {{ new Date(item.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }}
            </p>
          </div>
        </div>

        <AppButton
          v-if="isAdmin"
          variant="secondary"
          size="sm"
          :loading="promotingId === item.id"
          @click="emit('promote', item)"
        >
          <ArrowUpCircle class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
          Promote
        </AppButton>
      </li>
    </ul>
  </AppCard>
</template>
