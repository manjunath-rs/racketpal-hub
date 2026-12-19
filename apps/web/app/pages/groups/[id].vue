<script setup lang="ts">
import { buildWhatsAppUrl } from '@racketpal/shared'
import { Check, Copy, MapPin, MessageCircle, Plus, Save, Settings, Users } from 'lucide-vue-next'
import type { SavedCourt } from '~/components/courts/CourtCard.vue'
import type { RosterMember } from '~/components/groups/RosterList.vue'

definePageMeta({ middleware: 'auth' })

interface GroupDetailResponse {
  group: {
    id: string
    name: string
    description: string | null
    defaultVenue: string | null
    defaultMaxPlayers: number
    defaultCurrency: string
    defaultPaymentUpi: string | null
    defaultPaymentInstructions: string | null
    inviteCode: string
  }
  myRole: 'admin' | 'member'
  members: RosterMember[]
  courts: SavedCourt[]
}

const route = useRoute()
const config = useRuntimeConfig()
const { request, extractApiError } = useApi()
const { user } = useAuth()

const groupId = computed(() => String(route.params.id))
const activeTab = ref<'roster' | 'courts' | 'settings'>('roster')
const copied = ref(false)
const actionError = ref<string | null>(null)

const courtModalOpen = ref(false)
const editingCourt = ref<SavedCourt | null>(null)

const { data, pending, refresh } = await useAsyncData(
  () => `group-detail-${groupId.value}`,
  () => request<GroupDetailResponse>(`/groups/${groupId.value}`),
  { server: false },
)

const isAdmin = computed(() => data.value?.myRole === 'admin')

const inviteUrl = computed(() => {
  const code = data.value?.group.inviteCode
  if (!code) return ''
  return `${config.public.appUrl}/groups/join/${code}`
})

const whatsAppInviteUrl = computed(() => {
  if (!data.value) return '#'
  const msg = `🏸 Join *${data.value.group.name}* on RacketPal to get badminton invites & split court fees:\n${inviteUrl.value}`
  return buildWhatsAppUrl(msg)
})

async function copyInviteLink() {
  if (!inviteUrl.value || !import.meta.client) return
  await navigator.clipboard.writeText(inviteUrl.value)
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

async function handleToggleRole(member: RosterMember) {
  actionError.value = null
  try {
    const nextRole = member.role === 'admin' ? 'member' : 'admin'
    await request(`/groups/${groupId.value}/members/${member.id}`, {
      method: 'PATCH',
      body: { role: nextRole },
    })
    await refresh()
  } catch (err) {
    actionError.value = extractApiError(err, 'Could not update member role')
  }
}

async function handleRemoveMember(member: RosterMember) {
  actionError.value = null
  try {
    await request(`/groups/${groupId.value}/members/${member.id}`, { method: 'DELETE' })
    if (member.userId === user.value?.id) {
      await navigateTo('/groups')
      return
    }
    await refresh()
  } catch (err) {
    actionError.value = extractApiError(err, 'Could not remove member')
  }
}

function openAddCourt() {
  editingCourt.value = null
  courtModalOpen.value = true
}

function openEditCourt(court: SavedCourt) {
  editingCourt.value = court
  courtModalOpen.value = true
}

async function handleArchiveCourt(court: SavedCourt) {
  actionError.value = null
  try {
    await request(`/courts/${court.id}`, { method: 'DELETE' })
    await refresh()
  } catch (err) {
    actionError.value = extractApiError(err, 'Could not archive court')
  }
}

// Settings form state
const editName = ref('')
const editVenue = ref('')
const editMaxPlayers = ref<number | string>(6)
const editUpi = ref('')
const editInstructions = ref('')
const savingSettings = ref(false)
const savedSettings = ref(false)

watch(
  data,
  (d) => {
    if (!d) return
    editName.value = d.group.name
    editVenue.value = d.group.defaultVenue ?? ''
    editMaxPlayers.value = d.group.defaultMaxPlayers
    editUpi.value = d.group.defaultPaymentUpi ?? ''
    editInstructions.value = d.group.defaultPaymentInstructions ?? ''
  },
  { immediate: true },
)

async function handleSaveSettings() {
  savingSettings.value = true
  savedSettings.value = false
  actionError.value = null
  try {
    await request(`/groups/${groupId.value}`, {
      method: 'PATCH',
      body: {
        name: editName.value,
        defaultVenue: editVenue.value || undefined,
        defaultMaxPlayers: Math.max(2, Number(editMaxPlayers.value || 4)),
        defaultPaymentUpi: editUpi.value || undefined,
        defaultPaymentInstructions: editInstructions.value || undefined,
      },
    })
    savedSettings.value = true
    await refresh()
  } catch (err) {
    actionError.value = extractApiError(err, 'Failed to update group settings')
  } finally {
    savingSettings.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div v-if="pending" class="h-44 animate-pulse rounded-2xl border border-slate-800 bg-surface-900/50" />

    <template v-else-if="data">
      <AppCard>
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div class="flex items-center gap-2">
              <h1 class="text-2xl font-bold text-white">
                {{ data.group.name }}
              </h1>
              <span
                v-if="isAdmin"
                class="rounded-full bg-brand-500/15 px-2.5 py-0.5 text-xs font-medium text-brand-300 ring-1 ring-brand-500/30"
              >
                Admin
              </span>
            </div>
            <p v-if="data.group.description" class="mt-1 text-sm text-slate-400">
              {{ data.group.description }}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <NuxtLink v-if="isAdmin" :to="`/sessions/new?groupId=${data.group.id}`">
              <AppButton size="sm">
                <Plus class="h-4 w-4" />
                New Session
              </AppButton>
            </NuxtLink>
            <AppButton variant="secondary" size="sm" @click="copyInviteLink">
              <Check v-if="copied" class="h-4 w-4 text-brand-400" />
              <Copy v-else class="h-4 w-4" />
              {{ copied ? 'Copied Link!' : 'Copy Invite Link' }}
            </AppButton>
            <a :href="whatsAppInviteUrl" target="_blank" rel="noopener noreferrer">
              <AppButton variant="whatsapp" size="sm">
                <MessageCircle class="h-4 w-4" />
                Share on WhatsApp
              </AppButton>
            </a>
          </div>
        </div>
      </AppCard>

      <div
        v-if="actionError"
        class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
      >
        {{ actionError }}
      </div>

      <!-- Tabs -->
      <div class="flex items-center gap-2 border-b border-slate-800 pb-2">
        <button
          type="button"
          :class="[
            'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition',
            activeTab === 'roster'
              ? 'bg-brand-500/15 text-brand-300'
              : 'text-slate-400 hover:bg-slate-900 hover:text-white',
          ]"
          @click="activeTab = 'roster'"
        >
          <Users class="h-4 w-4" />
          Roster ({{ data.members.length }})
        </button>

        <button
          type="button"
          :class="[
            'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition',
            activeTab === 'courts'
              ? 'bg-brand-500/15 text-brand-300'
              : 'text-slate-400 hover:bg-slate-900 hover:text-white',
          ]"
          @click="activeTab = 'courts'"
        >
          <MapPin class="h-4 w-4" />
          Saved Courts ({{ data.courts.length }})
        </button>

        <button
          v-if="isAdmin"
          type="button"
          :class="[
            'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition',
            activeTab === 'settings'
              ? 'bg-brand-500/15 text-brand-300'
              : 'text-slate-400 hover:bg-slate-900 hover:text-white',
          ]"
          @click="activeTab = 'settings'"
        >
          <Settings class="h-4 w-4" />
          Settings
        </button>
      </div>

      <!-- Roster Tab -->
      <AppCard v-if="activeTab === 'roster'" title="Saved Member Roster">
        <GroupsRosterList
          :members="data.members"
          :is-admin="isAdmin"
          :current-user-id="user?.id"
          @toggle-role="handleToggleRole"
          @remove="handleRemoveMember"
        />
      </AppCard>

      <!-- Saved Courts Tab -->
      <div v-else-if="activeTab === 'courts'" class="space-y-4">
        <div class="flex items-center justify-between">
          <p class="text-sm text-slate-400">
            Courts saved here are available to all group organizers when booking or expanding sessions.
          </p>
          <AppButton v-if="isAdmin" size="sm" @click="openAddCourt">
            <Plus class="h-4 w-4" />
            Add Court
          </AppButton>
        </div>

        <div v-if="data.courts.length === 0">
          <AppCard>
            <p class="py-6 text-center text-sm text-slate-400">
              No courts saved for this group yet.
            </p>
          </AppCard>
        </div>

        <div v-else class="grid gap-4 sm:grid-cols-2">
          <CourtsCourtCard
            v-for="court in data.courts"
            :key="court.id"
            :court="court"
            :can-manage="isAdmin"
            @edit="openEditCourt"
            @archive="handleArchiveCourt"
          />
        </div>

        <CourtsCourtFormModal
          v-model="courtModalOpen"
          :court="editingCourt"
          :group-id="data.group.id"
          @saved="() => refresh()"
        />
      </div>

      <!-- Settings Tab -->
      <AppCard v-else-if="activeTab === 'settings' && isAdmin" title="Group Defaults">
        <form class="space-y-4" @submit.prevent="handleSaveSettings">
          <AppInput id="edit-g-name" v-model="editName" label="Group Name" required />
          <div class="grid gap-4 sm:grid-cols-2">
            <AppInput id="edit-g-venue" v-model="editVenue" label="Default Venue" />
            <AppInput
              id="edit-g-max"
              v-model="editMaxPlayers"
              label="Default Max Players"
              type="number"
              required
            />
          </div>
          <AppInput id="edit-g-upi" v-model="editUpi" label="Default Organizer UPI ID" />
          <AppInput
            id="edit-g-inst"
            v-model="editInstructions"
            label="Default Payment Instructions"
          />
          <AppButton type="submit" :loading="savingSettings">
            <Check v-if="savedSettings" class="h-4 w-4" />
            <Save v-else class="h-4 w-4" />
            {{ savedSettings ? 'Saved!' : 'Save Changes' }}
          </AppButton>
        </form>
      </AppCard>
    </template>
  </div>
</template>
