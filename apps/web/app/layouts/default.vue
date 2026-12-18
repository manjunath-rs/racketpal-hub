<script setup lang="ts">
import { Home, LogIn, LogOut, MapPin, Settings, Users } from 'lucide-vue-next'

const route = useRoute()
const { user, isAuthenticated, fetchMe, logout } = useAuth()

onMounted(() => {
  void fetchMe()
})

const navItems = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/groups', label: 'Groups', icon: Users },
  { to: '/courts', label: 'Courts', icon: MapPin },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function isActive(to: string) {
  if (to === '/') return route.path === '/'
  return route.path.startsWith(to)
}

async function handleLogout() {
  await logout()
  await navigateTo('/login')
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
            <span class="hidden text-xs font-medium text-slate-400 md:inline">
              {{ user?.name }}
            </span>
            <AppButton variant="ghost" size="sm" @click="handleLogout">
              <LogOut class="h-4 w-4" />
              <span class="hidden sm:inline">Sign Out</span>
            </AppButton>
          </template>
          <NuxtLink v-else to="/login">
            <AppButton variant="primary" size="sm">
              <LogIn class="h-4 w-4" />
              Sign In
            </AppButton>
          </NuxtLink>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-4xl px-4 py-6">
      <slot />
    </main>

    <!-- Mobile bottom navigation -->
    <nav
      class="fixed inset-x-0 bottom-0 z-20 border-t border-slate-800/90 bg-surface-950/95 backdrop-blur sm:hidden"
    >
      <div class="grid grid-cols-4">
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
