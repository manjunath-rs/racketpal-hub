<script setup lang="ts">
import { Bell, CheckCheck, Home, LogIn, LogOut, MapPin, Users } from 'lucide-vue-next'
import { getInitials } from '~/utils/image'

interface UserNotification {
  id: string
  type: string
  title: string
  body: string
  actionUrl: string
  isRead: boolean
  createdAt: string
}

const route = useRoute()
const { request } = useApi()
const { user, isAuthenticated, isAdmin, unreadNotificationCount, fetchMe, logout } = useAuth()
const { openLogin } = useLoginModal()

const notifOpen = ref(false)
const notifLoading = ref(false)
const notifList = ref<UserNotification[]>([])

function handleVisibilityChange() {
  if (document.visibilityState === 'visible' && isAuthenticated.value) {
    void fetchMe(true)
  }
}

onMounted(() => {
  void fetchMe()
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onBeforeUnmount(() => {
  if (import.meta.client) {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }
})

const navItems = computed(() => [
  { to: '/', label: 'Home', icon: Home },
  ...(isAdmin.value ? [{ to: '/users', label: 'Users', icon: Users }] : []),
  { to: '/courts', label: 'Courts', icon: MapPin },
])

function isActive(to: string) {
  if (to === '/') return route.path === '/'
  return route.path.startsWith(to)
}

async function openNotifications() {
  notifOpen.value = true
  notifLoading.value = true
  try {
    const res = await request<{ notifications: UserNotification[]; unreadCount: number }>(
      '/notifications',
    )
    notifList.value = res.notifications
    unreadNotificationCount.value = res.unreadCount
  } catch {
    notifList.value = []
  } finally {
    notifLoading.value = false
  }
}

async function handleOpenNotificationItem(item: UserNotification) {
  if (!item.isRead) {
    item.isRead = true
    unreadNotificationCount.value = Math.max(0, unreadNotificationCount.value - 1)
    void request(`/notifications/${item.id}/read`, { method: 'PATCH' }).catch(() => undefined)
  }
  notifOpen.value = false
  await navigateTo(item.actionUrl || '/')
}

async function handleMarkAllRead() {
  try {
    await request('/notifications/read-all', { method: 'POST' })
    notifList.value = notifList.value.map((n) => ({ ...n, isRead: true }))
    unreadNotificationCount.value = 0
  } catch {
    // ignore
  }
}

async function handleLogout() {
  await logout()
  await navigateTo('/')
  openLogin()
}
</script>

<template>
  <div class="min-h-screen bg-surface-950 pb-20 text-slate-100 sm:pb-8">
    <header class="sticky top-0 z-20 border-b border-slate-800/80 bg-surface-950/90 backdrop-blur">
      <div class="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
        <NuxtLink to="/" class="flex items-center gap-2 font-semibold tracking-tight text-white">
          <span
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/15 text-brand-400 ring-1 ring-brand-500/30"
          >
            🏸
          </span>
          <span>RacketPal</span>
        </NuxtLink>

        <nav class="hidden items-center gap-1 sm:flex">
          <NuxtLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            :class="[
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition',
              isActive(item.to)
                ? 'bg-brand-500/15 text-brand-400'
                : 'text-slate-400 hover:bg-slate-900 hover:text-white',
            ]"
          >
            <component :is="item.icon" class="h-4 w-4" />
            {{ item.label }}
          </NuxtLink>
        </nav>

        <div class="flex items-center gap-2">
          <template v-if="isAuthenticated">
            <button
              type="button"
              class="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-900 hover:text-white"
              aria-label="Notifications"
              @click="openNotifications"
            >
              <Bell class="h-4 w-4" />
              <span
                v-if="unreadNotificationCount > 0"
                class="absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-slate-950"
              >
                {{ unreadNotificationCount > 9 ? '9+' : unreadNotificationCount }}
              </span>
            </button>
            <NuxtLink
              to="/profile"
              :class="[
                'inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium transition ring-1 ring-inset',
                isActive('/profile')
                  ? 'bg-brand-500/15 text-brand-300 ring-brand-500/30'
                  : 'text-slate-300 ring-transparent hover:bg-slate-900 hover:text-white',
              ]"
              title="View & edit profile"
            >
              <span
                class="inline-flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-700 bg-brand-500/15 text-[11px] font-bold text-brand-300"
              >
                <img
                  v-if="user?.avatarUrl"
                  :src="user.avatarUrl"
                  :alt="user.name"
                  class="h-full w-full object-cover"
                >
                <span v-else>{{ getInitials(user?.name || 'U') }}</span>
              </span>
              <span class="hidden max-w-36 truncate sm:inline">
                {{ user?.name }}
              </span>
              <span
                v-if="isAdmin"
                class="hidden rounded-full bg-brand-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-300 sm:inline"
              >
                Admin
              </span>
            </NuxtLink>
            <AppButton variant="ghost" size="sm" @click="handleLogout">
              <LogOut class="h-4 w-4" />
              <span class="hidden sm:inline">Sign Out</span>
            </AppButton>
          </template>
          <AppButton v-else variant="primary" size="sm" @click="openLogin()">
            <LogIn class="h-4 w-4" />
            Sign In
          </AppButton>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-4xl px-4 py-6">
      <slot />
    </main>

    <AppModal
      v-model="notifOpen"
      title="Notifications"
      subtitle="Weekly session registration invites and waitlist updates."
    >
      <div v-if="notifLoading" class="space-y-2">
        <div v-for="n in 3" :key="n" class="h-14 animate-pulse rounded-xl bg-surface-950/70" />
      </div>

      <div v-else-if="notifList.length === 0" class="py-6 text-center text-xs text-slate-400">
        No notifications yet.
      </div>

      <ul v-else class="divide-y divide-slate-800/80">
        <li v-for="item in notifList" :key="item.id" class="py-2.5 first:pt-0 last:pb-0">
          <button
            type="button"
            class="w-full rounded-xl p-2 text-left transition hover:bg-surface-950/70"
            @click="handleOpenNotificationItem(item)"
          >
            <div class="flex items-start justify-between gap-2">
              <p :class="['text-sm font-semibold', item.isRead ? 'text-slate-300' : 'text-white']">
                {{ item.title }}
              </p>
              <span
                v-if="!item.isRead"
                class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-400"
              />
            </div>
            <p class="mt-1 text-xs text-slate-400">
              {{ item.body }}
            </p>
          </button>
        </li>
      </ul>

      <template v-if="unreadNotificationCount > 0" #footer>
        <div class="flex justify-end">
          <AppButton variant="secondary" size="sm" @click="handleMarkAllRead">
            <CheckCheck class="h-3.5 w-3.5" />
            Mark all as read
          </AppButton>
        </div>
      </template>
    </AppModal>

    <!-- Mobile bottom navigation -->
    <nav
      class="fixed inset-x-0 bottom-0 z-20 border-t border-slate-800/90 bg-surface-950/95 backdrop-blur sm:hidden"
    >
      <div :class="['grid', navItems.length === 3 ? 'grid-cols-3' : 'grid-cols-2']">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          :class="[
            'flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium transition',
            isActive(item.to) ? 'text-brand-400' : 'text-slate-400 hover:text-white',
          ]"
        >
          <component :is="item.icon" class="h-5 w-5" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </div>
    </nav>
  </div>
</template>
