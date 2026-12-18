<script setup lang="ts">
import { Users } from 'lucide-vue-next'

definePageMeta({ layout: 'public' })

const route = useRoute()
const { user, fetchMe } = useAuth()
const { request, extractApiError } = useApi()

const code = computed(() => String(route.params.code))
const joining = ref(false)
const errorMessage = ref<string | null>(null)

onMounted(async () => {
  await fetchMe()
})

async function handleJoin() {
  if (!user.value) {
    await navigateTo({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  joining.value = true
  errorMessage.value = null
  try {
    const res = await request<{ group: { id: string } }>(`/groups/join/${code.value}`, {
      method: 'POST',
    })
    await navigateTo(`/groups/${res.group.id}`)
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Invalid or expired invite link')
  } finally {
    joining.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-md py-10">
    <AppCard>
      <div class="flex flex-col items-center text-center">
        <span class="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-400 ring-1 ring-brand-500/30">
          <Users class="h-7 w-7" />
        </span>
        <h1 class="mt-4 text-xl font-bold text-white">
          You're invited to a RacketPal group!
        </h1>
        <p class="mt-1.5 text-sm text-slate-400">
          Join the saved roster to get instant badminton session invites, waitlist alerts, and payment details.
        </p>

        <div
          v-if="errorMessage"
          class="mt-4 w-full rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
        >
          {{ errorMessage }}
        </div>

        <AppButton class="mt-6" full-width :loading="joining" @click="handleJoin">
          {{ user ? 'Join Group Now' : 'Sign In to Join Group' }}
        </AppButton>
      </div>
    </AppCard>
  </div>
</template>
