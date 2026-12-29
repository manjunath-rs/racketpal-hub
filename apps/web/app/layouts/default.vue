<script setup lang="ts">
import {
  Bell,
  CheckCheck,
  ChevronDown,
  Home,
  LogIn,
  LogOut,
  MapPin,
  User as UserIcon,
  Users,
} from 'lucide-vue-next'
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
const accountMenuOpen = ref(false)
const accountMenuRef = ref<HTMLDivElement | null>(null)
const isScrolled = ref(false)

function handleScroll() {
  isScrolled.value = window.scrollY > 8
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible' && isAuthenticated.value) {
    void fetchMe(true)
  }
}

function handleDocumentPointerDown(event: PointerEvent) {
  if (!accountMenuOpen.value) return
  const target = event.target as Node | null
  if (target && accountMenuRef.value?.contains(target)) return
  accountMenuOpen.value = false
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && accountMenuOpen.value) {
    accountMenuOpen.value = false
  }
}

watch(
  () => route.fullPath,
  () => {
    accountMenuOpen.value = false
  },
)

onMounted(() => {
  void fetchMe()
  handleScroll()
  window.addEventListener('scroll', handleScroll, { passive: true })
  document.addEventListener('visibilitychange', handleVisibilityChange)
  document.addEventListener('pointerdown', handleDocumentPointerDown, true)
  window.addEventListener('keydown', handleDocumentKeydown)
})

onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('scroll', handleScroll)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
    window.removeEventListener('keydown', handleDocumentKeydown)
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
  accountMenuOpen.value = false
  await logout()
  await navigateTo('/')
  openLogin()
}
</script>

<template>
  <div
    :class="[
      'flex min-h-screen flex-col text-slate-900 dark:text-slate-100 sm:pb-0',
      isAuthenticated ? 'pb-16' : 'pb-0',
    ]"
  >
    <header
      :class="[
        'sticky top-0 z-20 transition-all duration-200',
        isScrolled
          ? 'bg-[#e6f3ec]/90 shadow-sm shadow-emerald-950/8 backdrop-blur-md dark:bg-[#07191a]/88 dark:shadow-black/30'
          : 'bg-transparent',
      ]"
    >
      <div class="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4">
        <!-- Left: Brand -->
        <NuxtLink to="/" class="shrink-0 transition-opacity hover:opacity-90">
          <AppLogo size="md" />
        </NuxtLink>

        <!-- Right: Sporty Slanted Athletic Tabs + Compact Utility & Account Controls -->
        <div class="flex shrink-0 items-center gap-3">
          <template v-if="isAuthenticated">
            <nav
              class="hidden items-center gap-1.5 sm:flex"
              aria-label="Primary navigation"
            >
              <NuxtLink
                v-for="item in navItems"
                :key="item.to"
                :to="item.to"
                :class="[
                  'group inline-flex -skew-x-10 items-center rounded-[4px] border-l-[3px] px-3 py-1.5 font-logo text-xs font-bold uppercase tracking-wider transition-all duration-150',
                  isActive(item.to)
                    ? 'border-emerald-500 bg-emerald-500/14 text-emerald-700 shadow-2xs dark:border-brand-400 dark:bg-brand-500/16 dark:text-brand-300'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-white/6 dark:hover:text-white',
                ]"
              >
                <span class="inline-flex skew-x-10 items-center gap-1.5">
                  <component
                    :is="item.icon"
                    :class="[
                      'h-3.5 w-3.5 transition-colors',
                      isActive(item.to)
                        ? 'text-emerald-600 dark:text-brand-400'
                        : 'text-slate-400 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-200',
                    ]"
                  />
                  <span>{{ item.label }}</span>
                </span>
              </NuxtLink>
            </nav>

            <span
              class="hidden h-5 w-px bg-emerald-900/12 dark:bg-emerald-400/15 sm:block"
              aria-hidden="true"
            />
          </template>

          <div class="flex items-center gap-2">
            <ThemeToggle />

            <template v-if="isAuthenticated">
              <button
                type="button"
                class="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-900/12 bg-white/65 text-slate-700 shadow-2xs backdrop-blur-sm transition hover:border-emerald-600/35 hover:bg-white/90 hover:text-emerald-700 dark:border-emerald-400/15 dark:bg-emerald-950/50 dark:text-slate-200 dark:shadow-none dark:hover:border-brand-400/40 dark:hover:bg-emerald-900/50 dark:hover:text-brand-300"
                aria-label="Notifications"
                title="Notifications"
                @click="openNotifications"
              >
                <Bell class="h-4 w-4" />
                <span
                  v-if="unreadNotificationCount > 0"
                  class="absolute -right-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white ring-2 ring-[#e6f3ec] dark:bg-brand-500 dark:text-slate-950 dark:ring-[#07191a]"
                >
                  {{ unreadNotificationCount > 9 ? '9+' : unreadNotificationCount }}
                </span>
              </button>

              <!-- Compact Account Dropdown -->
              <div ref="accountMenuRef" class="relative">
                <button
                  type="button"
                  class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-900/12 bg-white/65 pl-1 pr-2 text-xs font-medium text-slate-700 shadow-2xs backdrop-blur-sm transition hover:border-emerald-600/35 hover:bg-white/90 dark:border-emerald-400/15 dark:bg-emerald-950/50 dark:text-slate-200 dark:shadow-none dark:hover:border-brand-400/40 dark:hover:bg-emerald-900/50"
                  aria-haspopup="menu"
                  :aria-expanded="accountMenuOpen"
                  aria-label="Account menu"
                  @click="accountMenuOpen = !accountMenuOpen"
                >
                  <span
                    class="inline-flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-emerald-500/15 text-[11px] font-bold text-emerald-700 dark:bg-brand-500/20 dark:text-brand-300"
                  >
                    <img
                      v-if="user?.avatarUrl"
                      :src="user.avatarUrl"
                      :alt="user.name"
                      class="h-full w-full object-cover"
                    >
                    <span v-else>{{ getInitials(user?.name || 'U') }}</span>
                  </span>
                  <ChevronDown
                    :class="[
                      'h-3.5 w-3.5 text-slate-400 transition-transform duration-150',
                      accountMenuOpen ? 'rotate-180 text-emerald-600 dark:text-brand-400' : '',
                    ]"
                  />
                </button>

                <div
                  v-if="accountMenuOpen"
                  role="menu"
                  class="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/12 backdrop-blur-md dark:border-slate-800 dark:bg-surface-900/95 dark:shadow-2xl dark:shadow-black/60"
                >
                  <div class="border-b border-slate-200/80 px-3 py-2.5 dark:border-slate-800">
                    <div class="flex items-center justify-between gap-2">
                      <p class="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {{ user?.name }}
                      </p>
                      <span
                        :class="[
                          'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                          isAdmin
                            ? 'bg-emerald-500/15 text-emerald-700 dark:bg-brand-500/20 dark:text-brand-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                        ]"
                      >
                        {{ isAdmin ? 'Admin' : 'Player' }}
                      </span>
                    </div>
                    <p v-if="user?.email" class="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {{ user.email }}
                    </p>
                  </div>

                  <div class="py-1">
                    <NuxtLink
                      to="/profile"
                      role="menuitem"
                      :class="[
                        'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition',
                        isActive('/profile')
                          ? 'bg-emerald-500/12 text-emerald-700 dark:bg-brand-500/15 dark:text-brand-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/80',
                      ]"
                      @click="accountMenuOpen = false"
                    >
                      <UserIcon class="h-4 w-4" />
                      <span>My Profile</span>
                    </NuxtLink>

                    <button
                      type="button"
                      role="menuitem"
                      class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/15"
                      @click="handleLogout"
                    >
                      <LogOut class="h-4 w-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              </div>
            </template>
            <AppButton v-else variant="primary" size="sm" @click="openLogin()">
              <LogIn class="h-4 w-4" />
              Sign In
            </AppButton>
          </div>
        </div>
      </div>

      <!-- Luminous fading emerald hairline divider -->
      <div
        :class="[
          'h-px w-full transition-opacity duration-200',
          isScrolled
            ? 'bg-gradient-to-r from-emerald-500/15 via-emerald-500/50 to-teal-400/15 dark:from-brand-400/15 dark:via-brand-400/45 dark:to-teal-300/15'
            : 'bg-gradient-to-r from-transparent via-emerald-600/35 to-transparent dark:via-brand-400/30',
        ]"
        aria-hidden="true"
      />
    </header>

    <main class="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
      <slot />
    </main>

    <AppFooter />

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
      class="fixed inset-x-0 bottom-0 z-20 border-t border-emerald-900/10 bg-[#e6f3ec]/92 px-2 py-1.5 backdrop-blur-md dark:border-emerald-400/12 dark:bg-[#07191a]/90 sm:hidden"
      aria-label="Mobile navigation"
    >
      <div :class="['grid gap-1', navItems.length === 3 ? 'grid-cols-3' : 'grid-cols-2']">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          :class="[
            'flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg border text-[11px] font-semibold transition-all',
            isActive(item.to)
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-brand-400/30 dark:bg-brand-500/12 dark:text-brand-300'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
          ]"
        >
          <component :is="item.icon" class="h-4 w-4" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </div>
    </nav>
  </div>
</template>
