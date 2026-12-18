<script setup lang="ts">
import { Shield, ShieldOff, Trash2 } from 'lucide-vue-next'

export interface RosterMember {
  id: string
  userId: string
  role: 'admin' | 'member'
  nickname: string | null
  joinedAt: string
  name: string
  email: string | null
  phone: string | null
  avatarUrl: string | null
}

const props = defineProps<{
  members: readonly RosterMember[]
  isAdmin: boolean
  currentUserId?: string
}>()

const emit = defineEmits<{
  toggleRole: [member: RosterMember]
  remove: [member: RosterMember]
}>()
</script>

<template>
  <ul class="divide-y divide-slate-800/80">
    <li
      v-for="member in props.members"
      :key="member.id"
      class="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
    >
      <div class="flex items-center gap-3">
        <span
          class="inline-flex h-10 w-10 items-center justify-center rounded-full bg-surface-800 text-sm font-semibold text-brand-400 ring-1 ring-slate-700"
        >
          {{ member.name.slice(0, 1).toUpperCase() }}
        </span>
        <div>
          <div class="flex items-center gap-2">
            <p class="text-sm font-semibold text-white">
              {{ member.nickname || member.name }}
            </p>
            <span
              v-if="member.role === 'admin'"
              class="rounded-full bg-brand-500/15 px-2 py-0.5 text-[11px] font-medium text-brand-300 ring-1 ring-brand-500/30"
            >
              Admin
            </span>
          </div>
          <p class="text-xs text-slate-400">
            {{ member.email || member.phone || 'Member' }}
          </p>
        </div>
      </div>

      <div class="flex items-center gap-1.5">
        <AppButton
          v-if="props.isAdmin"
          variant="ghost"
          size="sm"
          @click="emit('toggleRole', member)"
        >
          <ShieldOff v-if="member.role === 'admin'" class="h-3.5 w-3.5" />
          <Shield v-else class="h-3.5 w-3.5 text-brand-400" />
          <span>{{ member.role === 'admin' ? 'Make Member' : 'Make Admin' }}</span>
        </AppButton>

        <AppButton
          v-if="props.isAdmin || member.userId === props.currentUserId"
          variant="ghost"
          size="sm"
          @click="emit('remove', member)"
        >
          <Trash2 class="h-3.5 w-3.5 text-rose-400" />
          <span class="text-rose-300">
            {{ member.userId === props.currentUserId ? 'Leave' : 'Remove' }}
          </span>
        </AppButton>
      </div>
    </li>
  </ul>
</template>
