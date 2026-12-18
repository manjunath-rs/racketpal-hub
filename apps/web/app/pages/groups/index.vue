<script setup lang="ts">
import { ArrowRight, MapPin, Plus, Users } from 'lucide-vue-next'
import type { GroupSummary } from '~/components/groups/GroupFormModal.vue'

definePageMeta({ middleware: 'auth' })

const { request } = useApi()

const createOpen = ref(false)

const { data, pending, refresh } = await useAsyncData(
  'my-groups',
  async () => {
    const res = await request<{ groups: GroupSummary[] }>('/groups')
    return res.groups
  },
  { server: false },
)

const groupsList = computed(() => data.value ?? [])

async function handleCreated(group: GroupSummary) {
  await refresh()
  await navigateTo(`/groups/${group.id}`)
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-white">
          Friend Groups
        </h1>
        <p class="mt-1 text-sm text-slate-400">
          Reusable badminton squads with saved rosters, courts, and payment settings.
        </p>
      </div>
      <AppButton @click="createOpen = true">
        <Plus class="h-4 w-4" />
        Create Group
      </AppButton>
    </div>

    <div v-if="pending" class="grid gap-4 sm:grid-cols-2">
      <div
        v-for="n in 2"
        :key="n"
        class="h-36 animate-pulse rounded-2xl border border-slate-800 bg-surface-900/50"
      />
    </div>

    <div v-else-if="groupsList.length === 0">
      <AppCard>
        <div class="flex flex-col items-center justify-center py-8 text-center">
          <span class="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-400">
            <Users class="h-6 w-6" />
          </span>
          <h2 class="mt-3 text-base font-semibold text-white">
            No badminton groups yet
          </h2>
          <p class="mt-1 max-w-sm text-xs text-slate-400">
            Create your first friend group to invite players via WhatsApp, save your regular courts, and organize sessions.
          </p>
          <AppButton class="mt-4" @click="createOpen = true">
            <Plus class="h-4 w-4" />
            Create Your First Group
          </AppButton>
        </div>
      </AppCard>
    </div>

    <div v-else class="grid gap-4 sm:grid-cols-2">
      <NuxtLink v-for="group in groupsList" :key="group.id" :to="`/groups/${group.id}`" class="block group">
        <AppCard class="transition group-hover:border-brand-500/40">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 class="text-base font-semibold text-white group-hover:text-brand-400 transition">
                {{ group.name }}
              </h2>
              <p v-if="group.description" class="mt-1 line-clamp-2 text-xs text-slate-400">
                {{ group.description }}
              </p>
            </div>
            <span
              v-if="group.myRole === 'admin'"
              class="rounded-full bg-brand-500/15 px-2.5 py-0.5 text-[11px] font-medium text-brand-300 ring-1 ring-brand-500/30"
            >
              Admin
            </span>
          </div>

          <div class="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div class="flex flex-wrap items-center gap-3">
              <span class="inline-flex items-center gap-1">
                <Users class="h-3.5 w-3.5 text-slate-500" />
                {{ group.memberCount }} member{{ group.memberCount === 1 ? '' : 's' }}
              </span>
              <span v-if="group.defaultVenue" class="inline-flex items-center gap-1">
                <MapPin class="h-3.5 w-3.5 text-slate-500" />
                {{ group.defaultVenue }}
              </span>
            </div>
            <ArrowRight class="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-brand-400" />
          </div>
        </AppCard>
      </NuxtLink>
    </div>

    <GroupsGroupFormModal v-model="createOpen" @created="handleCreated" />
  </div>
</template>
