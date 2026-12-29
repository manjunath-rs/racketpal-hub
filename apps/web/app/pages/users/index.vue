<script setup lang="ts">
import { buildWhatsAppUrl, type PlayerLevel, type SessionStatus } from '@racketpal/shared'
import {
  Bell,
  CalendarPlus,
  Camera,
  Check,
  Copy,
  Download,
  Mail,
  MessageCircle,
  Search,
  Send,
  Users,
} from 'lucide-vue-next'
import { downloadXlsx, type ExcelRow } from '~/utils/excel'
import { getInitials, resizePhotoToDataUrl } from '~/utils/image'

definePageMeta({ middleware: 'admin' })

interface RegisteredUserItem {
  id: string
  name: string
  email: string | null
  phone: string | null
  address: string | null
  avatarUrl: string | null
  playerLevel: PlayerLevel | null
  createdAt: string
}

interface SessionItem {
  id: string
  title: string
  sessionDate: string
  startTime: string
  endTime: string
  venue: string
  maxPlayers: number
  goingCount: number
  waitlistCount: number
  inviteToken: string
  status: SessionStatus
}

const config = useRuntimeConfig()
const { request, extractApiError } = useApi()

const searchQuery = ref('')
const levelFilter = ref<PlayerLevel | 'all'>('all')
const selectedUserIds = ref<string[]>([])
const selectedSessionIds = ref<string[]>([])
const customMessage = ref(
  'Weekly badminton session registration is now open! Tap the link to confirm your spot.',
)

const sending = ref(false)
const updatingUserId = ref<string | null>(null)
const photoInputRef = ref<HTMLInputElement | null>(null)
const photoTargetUser = ref<RegisteredUserItem | null>(null)
const successMessage = ref<string | null>(null)
const errorMessage = ref<string | null>(null)
const copiedMessage = ref(false)
const copiedEmails = ref(false)

const playerLevelOptions: Array<{ value: PlayerLevel; label: string }> = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'proficient', label: 'Proficient' },
]

const filterRatingOptions = [
  { value: 'all', label: 'All Ratings' },
  ...playerLevelOptions,
] as const

const rowRatingOptions = [
  { value: '', label: 'Select rating' },
  ...playerLevelOptions,
] as const

const playerLevelLabels: Record<PlayerLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  proficient: 'Proficient',
}

const { data, pending, error } = await useAsyncData(
  'registered-users-and-sessions',
  async () => {
    const [usersRes, sessionsRes] = await Promise.all([
      request<{ users: RegisteredUserItem[] }>('/users'),
      request<{ sessions: SessionItem[] }>('/sessions'),
    ])
    return {
      users: usersRes.users,
      sessions: sessionsRes.sessions,
    }
  },
  { server: false },
)

const allUsers = computed(() => data.value?.users ?? [])
const allSessions = computed(() => data.value?.sessions ?? [])

const selectableSessions = computed(() =>
  allSessions.value.filter((s) => s.status !== 'cancelled' && s.status !== 'completed'),
)

watch(
  data,
  (val) => {
    if (!val) return
    if (selectedUserIds.value.length === 0 && val.users.length > 0) {
      selectedUserIds.value = val.users.map((u) => u.id)
    }
    if (selectedSessionIds.value.length === 0) {
      const active = val.sessions.filter((s) => s.status === 'open' || s.status === 'full')
      if (active.length > 0) {
        selectedSessionIds.value = active.slice(0, 3).map((s) => s.id)
      }
    }
  },
  { immediate: true },
)

const filteredUsers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return allUsers.value.filter((u) => {
    if (levelFilter.value !== 'all' && u.playerLevel !== levelFilter.value) return false
    if (!q) return true
    return (
      u.name.toLowerCase().includes(q) ||
      (u.email?.toLowerCase().includes(q) ?? false) ||
      (u.phone?.toLowerCase().includes(q) ?? false)
    )
  })
})

const selectedUsers = computed(() =>
  allUsers.value.filter((u) => selectedUserIds.value.includes(u.id)),
)

const selectedSessions = computed(() =>
  allSessions.value.filter((s) => selectedSessionIds.value.includes(s.id)),
)

const allFilteredSelected = computed(
  () =>
    filteredUsers.value.length > 0 &&
    filteredUsers.value.every((u) => selectedUserIds.value.includes(u.id)),
)

function toggleSelectAllFiltered() {
  if (allFilteredSelected.value) {
    const visibleIds = new Set(filteredUsers.value.map((u) => u.id))
    selectedUserIds.value = selectedUserIds.value.filter((id) => !visibleIds.has(id))
  } else {
    const merged = new Set([...selectedUserIds.value, ...filteredUsers.value.map((u) => u.id)])
    selectedUserIds.value = Array.from(merged)
  }
}

function toggleUser(userId: string) {
  if (selectedUserIds.value.includes(userId)) {
    selectedUserIds.value = selectedUserIds.value.filter((id) => id !== userId)
  } else {
    selectedUserIds.value = [...selectedUserIds.value, userId]
  }
}

function toggleSession(sessionId: string) {
  if (selectedSessionIds.value.includes(sessionId)) {
    selectedSessionIds.value = selectedSessionIds.value.filter((id) => id !== sessionId)
  } else {
    selectedSessionIds.value = [...selectedSessionIds.value, sessionId]
  }
}

function buildWeeklyNotificationText() {
  const lines = [`🏸 *RacketPalHub Weekly Registration*`, customMessage.value.trim(), '']
  for (const s of selectedSessions.value) {
    const venuePart = s.venue && s.venue !== 'TBD' ? ` • ${s.venue}` : ''
    lines.push(
      `📅 *${s.title}* — ${s.sessionDate} (${s.startTime.slice(0, 5)}–${s.endTime.slice(0, 5)})${venuePart}`,
      `${config.public.appUrl}/invite/${s.inviteToken}`,
      '',
    )
  }
  return lines.join('\n').trim()
}

function whatsAppUrlForUser(user: RegisteredUserItem) {
  const greeting = `Hi ${user.name.split(' ')[0]}!\n\n${buildWeeklyNotificationText()}`
  return buildWhatsAppUrl(greeting, user.phone)
}

async function copyWeeklyMessage() {
  if (!import.meta.client) return
  await navigator.clipboard.writeText(buildWeeklyNotificationText())
  copiedMessage.value = true
  setTimeout(() => {
    copiedMessage.value = false
  }, 2000)
}

async function copySelectedEmails() {
  if (!import.meta.client) return
  const emails = selectedUsers.value
    .map((u) => u.email)
    .filter((e): e is string => Boolean(e))
  if (emails.length === 0) return
  await navigator.clipboard.writeText(emails.join(', '))
  copiedEmails.value = true
  setTimeout(() => {
    copiedEmails.value = false
  }, 2000)
}

async function handleLevelChange(user: RegisteredUserItem, rawValue: string) {
  const nextLevel = (rawValue || null) as PlayerLevel | null
  updatingUserId.value = user.id
  errorMessage.value = null
  try {
    const res = await request<{ user: RegisteredUserItem }>(`/users/${user.id}`, {
      method: 'PATCH',
      body: { playerLevel: nextLevel },
    })
    user.playerLevel = res.user.playerLevel
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Could not update self-rating')
  } finally {
    updatingUserId.value = null
  }
}

function triggerPhotoUpload(user: RegisteredUserItem) {
  photoTargetUser.value = user
  if (photoInputRef.value) {
    photoInputRef.value.value = ''
    photoInputRef.value.click()
  }
}

async function handlePhotoSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const target = photoTargetUser.value
  if (!file || !target) return

  updatingUserId.value = target.id
  errorMessage.value = null
  try {
    const avatarUrl = await resizePhotoToDataUrl(file)
    const res = await request<{ user: RegisteredUserItem }>(`/users/${target.id}`, {
      method: 'PATCH',
      body: { avatarUrl },
    })
    target.avatarUrl = res.user.avatarUrl
  } catch (err) {
    errorMessage.value =
      err instanceof Error ? err.message : extractApiError(err, 'Could not update player photo')
  } finally {
    updatingUserId.value = null
    photoTargetUser.value = null
  }
}

function downloadUsersExcel() {
  const rows: ExcelRow[] = [
    [
      { value: '#', style: 'header' },
      { value: 'Name', style: 'header' },
      { value: 'Self-Rating', style: 'header' },
      { value: 'Email', style: 'header' },
      { value: 'Phone / WhatsApp', style: 'header' },
      { value: 'Address', style: 'header' },
      { value: 'Registered On', style: 'header' },
    ],
    ...allUsers.value.map(
      (u, idx): ExcelRow => [
        idx + 1,
        u.name,
        u.playerLevel ? playerLevelLabels[u.playerLevel] : '',
        u.email ?? '',
        u.phone ?? '',
        u.address ?? '',
        new Date(u.createdAt).toLocaleDateString([], {
          year: 'numeric',
          month: 'short',
          day: '2-digit',
        }),
      ],
    ),
  ]
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  downloadXlsx(`racketpalhub-registered-users-${today}.xlsx`, [{ name: 'Registered Users', rows }])
}

async function handleSendNotification() {
  errorMessage.value = null
  successMessage.value = null

  if (selectedSessionIds.value.length === 0) {
    errorMessage.value = 'Please select at least one session to send a registration notification.'
    return
  }
  if (selectedUserIds.value.length === 0) {
    errorMessage.value = 'Please select at least one registered user.'
    return
  }

  sending.value = true
  try {
    const res = await request<{ sentCount: number }>('/users/notify-session', {
      method: 'POST',
      body: {
        userIds: selectedUserIds.value,
        sessionIds: selectedSessionIds.value,
        message: customMessage.value.trim() || undefined,
      },
    })
    successMessage.value = `Weekly registration notification sent to ${res.sentCount} registered user${res.sentCount === 1 ? '' : 's'}!`
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Failed to send registration notification')
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-slate-900 dark:text-white">
          RacketPalHub Registered Users
        </h1>
        <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Select registered players and send weekly session registration notifications in one tap.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <AppButton
          v-if="allUsers.length > 0"
          variant="secondary"
          size="sm"
          @click="downloadUsersExcel"
        >
          <Download class="h-3.5 w-3.5" />
          Download Excel
        </AppButton>
        <NuxtLink to="/sessions/new">
          <AppButton size="sm">
            <CalendarPlus class="h-4 w-4" />
            New Session
          </AppButton>
        </NuxtLink>
      </div>
    </div>

    <div
      v-if="errorMessage || error"
      class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
    >
      {{ errorMessage || extractApiError(error, 'Failed to load registered users') }}
    </div>

    <div
      v-if="successMessage"
      class="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200"
    >
      <Check class="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <span>{{ successMessage }}</span>
    </div>

    <!-- Weekly Session Notification Composer -->
    <AppCard
      title="Send Weekly Session Registration Notification"
      subtitle="Pick the session(s) to announce, then notify all selected registered users."
    >
      <div class="space-y-4">
        <div class="space-y-2">
          <p class="text-xs font-medium text-slate-700 dark:text-slate-300">
            1. Select Session(s) to Include
          </p>

          <div
            v-if="selectableSessions.length === 0"
            class="rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-surface-950/60 dark:text-slate-400"
          >
            No open sessions found.
            <NuxtLink to="/sessions/new" class="font-semibold text-emerald-700 hover:underline dark:text-brand-400">
              Schedule a session first →
            </NuxtLink>
          </div>

          <div v-else class="grid gap-2 sm:grid-cols-2">
            <label
              v-for="s in selectableSessions"
              :key="s.id"
              :class="[
                'flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs transition',
                selectedSessionIds.includes(s.id)
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-slate-900 dark:border-brand-500/50 dark:bg-brand-500/10 dark:text-white'
                  : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-surface-950/60 dark:text-slate-300 dark:hover:border-slate-700',
              ]"
            >
              <input
                type="checkbox"
                class="mt-0.5 accent-emerald-600 dark:accent-emerald-500"
                :checked="selectedSessionIds.includes(s.id)"
                @change="toggleSession(s.id)"
              >
              <div class="min-w-0 flex-1">
                <p class="truncate font-semibold">
                  {{ s.title }}
                </p>
                <p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {{ s.sessionDate }} • {{ s.startTime.slice(0, 5) }}–{{ s.endTime.slice(0, 5) }}
                  <template v-if="s.venue && s.venue !== 'TBD'"> • {{ s.venue }}</template>
                </p>
              </div>
              <StatusBadge :status="s.status" />
            </label>
          </div>
        </div>

        <AppInput
          id="notify-message"
          v-model="customMessage"
          label="2. Registration Notification Message"
          placeholder="Weekly badminton registration is open!"
        />

        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3 dark:border-slate-800/80">
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Selected:
            <strong class="text-slate-900 dark:text-white">{{ selectedUserIds.length }}</strong>
            user{{ selectedUserIds.length === 1 ? '' : 's' }} •
            <strong class="text-slate-900 dark:text-white">{{ selectedSessionIds.length }}</strong>
            session{{ selectedSessionIds.length === 1 ? '' : 's' }}
          </p>

          <div class="flex flex-wrap items-center gap-2">
            <AppButton
              variant="secondary"
              size="sm"
              :disabled="selectedSessionIds.length === 0"
              @click="copyWeeklyMessage"
            >
              <Check v-if="copiedMessage" class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
              <Copy v-else class="h-3.5 w-3.5" />
              {{ copiedMessage ? 'Copied Message!' : 'Copy WhatsApp Text' }}
            </AppButton>

            <AppButton
              variant="secondary"
              size="sm"
              :disabled="selectedUsers.length === 0"
              @click="copySelectedEmails"
            >
              <Check v-if="copiedEmails" class="h-3.5 w-3.5 text-emerald-600 dark:text-brand-400" />
              <Mail v-else class="h-3.5 w-3.5" />
              {{ copiedEmails ? 'Copied Emails!' : 'Copy Emails' }}
            </AppButton>

            <AppButton
              size="sm"
              :loading="sending"
              :disabled="selectedUserIds.length === 0 || selectedSessionIds.length === 0"
              @click="handleSendNotification"
            >
              <Send class="h-3.5 w-3.5" />
              Send Notification ({{ selectedUserIds.length }})
            </AppButton>
          </div>
        </div>
      </div>
    </AppCard>

    <!-- Registered Users List -->
    <AppCard
      :title="`Registered Users (${allUsers.length})`"
      subtitle="Check or uncheck users to include them in your weekly registration notification."
    >
      <template #actions>
        <div class="flex flex-wrap items-center gap-2">
          <div class="w-36">
            <AppSelect
              v-model="levelFilter"
              size="sm"
              aria-label="Filter by self-rating"
              :options="filterRatingOptions"
            />
          </div>

          <div class="relative w-52">
            <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Search name, email, phone..."
              class="min-h-9 w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-slate-800 dark:bg-surface-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-brand-500"
            >
          </div>
        </div>
      </template>

      <input
        ref="photoInputRef"
        type="file"
        accept="image/*"
        class="hidden"
        @change="handlePhotoSelected"
      >

      <div v-if="pending" class="space-y-2">
        <div v-for="n in 4" :key="n" class="h-12 animate-pulse rounded-xl bg-slate-200/70 dark:bg-surface-950/60" />
      </div>

      <div v-else-if="filteredUsers.length === 0" class="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
        <Users class="mx-auto mb-2 h-6 w-6 text-slate-400 dark:text-slate-500" />
        No registered users found.
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead>
            <tr class="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th class="w-10 pb-3 pr-2">
                <input
                  type="checkbox"
                  class="accent-emerald-600 cursor-pointer dark:accent-emerald-500"
                  :checked="allFilteredSelected"
                  aria-label="Select all users"
                  @change="toggleSelectAllFiltered"
                >
              </th>
              <th class="pb-3 pr-3">
                Players Photo
              </th>
              <th class="pb-3 pr-3">
                Player
              </th>
              <th class="pb-3 pr-3">
                Self-Rating
              </th>
              <th class="pb-3 pr-3">
                Email
              </th>
              <th class="pb-3 pr-3">
                Phone / WhatsApp
              </th>
              <th class="pb-3 text-right">
                Notify
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            <tr
              v-for="u in filteredUsers"
              :key="u.id"
              class="transition hover:bg-slate-100/70 dark:hover:bg-surface-950/40"
            >
              <td class="py-3 pr-2">
                <input
                  type="checkbox"
                  class="accent-emerald-600 cursor-pointer dark:accent-emerald-500"
                  :checked="selectedUserIds.includes(u.id)"
                  :aria-label="`Select ${u.name}`"
                  @change="toggleUser(u.id)"
                >
              </td>

              <td class="whitespace-nowrap py-3 pr-3">
                <button
                  type="button"
                  class="group relative inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-emerald-600/25 bg-emerald-500/10 text-xs font-bold text-emerald-700 transition hover:border-emerald-500 dark:border-slate-700 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:border-brand-400"
                  :disabled="updatingUserId === u.id"
                  :title="`Upload photo for ${u.name}`"
                  @click="triggerPhotoUpload(u)"
                >
                  <img
                    v-if="u.avatarUrl"
                    :src="u.avatarUrl"
                    :alt="u.name"
                    class="h-full w-full object-cover"
                  >
                  <span v-else>{{ getInitials(u.name) }}</span>
                  <span
                    class="absolute inset-0 flex items-center justify-center bg-slate-950/65 opacity-0 transition group-hover:opacity-100"
                  >
                    <Camera class="h-4 w-4 text-white" />
                  </span>
                </button>
              </td>

              <td class="whitespace-nowrap py-3 pr-3">
                <p class="font-semibold text-slate-900 dark:text-white">
                  {{ u.name }}
                </p>
              </td>

              <td class="whitespace-nowrap py-3 pr-3">
                <div class="w-36">
                  <AppSelect
                    :model-value="u.playerLevel ?? ''"
                    size="xs"
                    :disabled="updatingUserId === u.id"
                    :aria-label="`Self-rating for ${u.name}`"
                    :options="rowRatingOptions"
                    @update:model-value="handleLevelChange(u, String($event ?? ''))"
                  />
                </div>
              </td>

              <td class="whitespace-nowrap py-3 pr-3 text-xs text-slate-600 dark:text-slate-300">
                {{ u.email || '—' }}
              </td>

              <td class="whitespace-nowrap py-3 pr-3 text-xs text-slate-600 dark:text-slate-300">
                {{ u.phone || '—' }}
              </td>

              <td class="whitespace-nowrap py-3 text-right">
                <a
                  v-if="u.phone && selectedSessionIds.length > 0"
                  :href="whatsAppUrlForUser(u)"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <AppButton variant="whatsapp" size="sm">
                    <MessageCircle class="h-3.5 w-3.5" />
                    WhatsApp
                  </AppButton>
                </a>
                <span
                  v-else
                  class="inline-flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500"
                >
                  <Bell class="h-3.5 w-3.5" />
                  In-App
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>
  </div>
</template>
