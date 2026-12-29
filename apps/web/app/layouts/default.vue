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
  <div
    :class="[
      'min-h-screen text-slate-900 dark:text-slate-100 sm:pb-8',
      isAuthenticated ? 'pb-20' : 'pb-8',
    ]"
  >
    <header class="sticky top-0 z-20 border-b border-emerald-950/10 bg-white/80 shadow-xs shadow-emerald-950/5 backdrop-blur-md dark:border-slate-800/80 dark:bg-surface-950/80 dark:shadow-none">
      <div class="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
        <NuxtLink to="/" class="transition-opacity hover:opacity-90">
          <AppLogo size="md" />
        </NuxtLink>

        <nav
          v-if="isAuthenticated"
          class="hidden items-center gap-1 rounded-xl border border-emerald-950/10 bg-slate-100/80 p-1 backdrop-blur-sm dark:border-slate-800/90 dark:bg-surface-900/85 sm:flex"
          aria-label="Primary navigation"
        >
          <NuxtLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            :class="[
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold tracking-wide transition',
              isActive(item.to)
                ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-emerald-500/20 dark:bg-brand-500/18 dark:text-brand-300 dark:shadow-none dark:ring-brand-500/35'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white',
            ]"
          >
            <component :is="item.icon" class="h-3.5 w-3.5" />
            <span>{{ item.label }}</span>
          </NuxtLink>
        </nav>

        <div class="flex items-center gap-2">
          <ThemeToggle />

          <template v-if="isAuthenticated">
            <button
              type="button"
              class="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-white"
              aria-label="Notifications"
              @click="openNotifications"
            >
              <Bell class="h-4 w-4" />
              <span
                v-if="unreadNotificationCount > 0"
                class="absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white dark:bg-brand-500 dark:text-slate-950"
              >
                {{ unreadNotificationCount > 9 ? '9+' : unreadNotificationCount }}
              </span>
            </button>
            <NuxtLink
              to="/profile"
              :class="[
                'inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium transition ring-1 ring-inset',
                isActive('/profile')
                  ? 'bg-emerald-600/10 text-emerald-700 ring-emerald-600/25 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30'
                  : 'text-slate-700 ring-transparent hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white',
              ]"
              title="View & edit profile"
            >
              <span
                class="inline-flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-emerald-600/25 bg-emerald-500/10 text-[11px] font-bold text-emerald-700 dark:border-slate-700 dark:bg-brand-500/15 dark:text-brand-300"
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
                class="hidden rounded-full bg-emerald-600/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:bg-brand-500/20 dark:text-brand-300 sm:inline"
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
        <div v-for="n in 3" :key="n" class="h-14 animate-pulse rounded-xl bg-slate-200/70 dark:bg-surface-950/70" />
      </div>

      <div v-else-if="notifList.length === 0" class="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
        No notifications yet.
      </div>

      <ul v-else class="divide-y divide-slate-200/80 dark:divide-slate-800/80">
        <li v-for="item in notifList" :key="item.id" class="py-2.5 first:pt-0 last:pb-0">
          <button
            type="button"
            class="w-full rounded-xl p-2 text-left transition hover:bg-slate-100/80 dark:hover:bg-surface-950/70"
            @click="handleOpenNotificationItem(item)"
          >
            <div class="flex items-start justify-between gap-2">
              <p
                :class="[
                  'text-sm font-semibold',
                  item.isRead
                    ? 'text-slate-600 dark:text-slate-300'
                    : 'text-slate-900 dark:text-white',
                ]"
              >
                {{ item.title }}
              </p>
              <span
                v-if="!item.isRead"
                class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500 dark:bg-brand-400"
              />
            </div>
            <p class="mt-1 text-xs text-slate-600 dark:text-slate-400">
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
      v-if="isAuthenticated"
      class="fixed inset-x-0 bottom-0 z-20 border-t border-emerald-950/10 bg-white/90 px-2 py-1.5 backdrop-blur-md dark:border-slate-800/90 dark:bg-surface-950/90 sm:hidden"
      aria-label="Mobile navigation"
    >
      <div :class="['grid gap-1', navItems.length === 3 ? 'grid-cols-3' : 'grid-cols-2']">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          :class="[
            'flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition',
            isActive(item.to)
              ? 'bg-emerald-500/12 text-emerald-700 dark:bg-brand-500/15 dark:text-brand-300'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
          ]"
        >
          <component :is="item.icon" class="h-4 w-4" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </div>
    </nav>
  </div>
</template>
