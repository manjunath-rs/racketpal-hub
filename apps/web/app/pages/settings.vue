<script setup lang="ts">
import type { PlayerLevel } from '@racketpal/shared'
import { Camera, Check, LogOut, Save } from 'lucide-vue-next'
import { getInitials, resizePhotoToDataUrl } from '~/utils/image'

definePageMeta({ middleware: 'auth' })

const { user, updateProfile, logoutAll } = useAuth()
const { openLogin } = useLoginModal()
const { extractApiError } = useApi()

const name = ref(user.value?.name ?? '')
const phone = ref(user.value?.phone ?? '')
const avatarUrl = ref<string | null>(user.value?.avatarUrl ?? null)
const playerLevel = ref<string>(user.value?.playerLevel ?? '')
const photoInputRef = ref<HTMLInputElement | null>(null)

const levelOptions = [
  { label: 'Select level (optional)', value: '' },
  { label: 'Beginner', value: 'beginner' },
  { label: 'Intermediate', value: 'intermediate' },
  { label: 'Proficient', value: 'proficient' },
] as const

watch(
  user,
  (u) => {
    if (!u) return
    name.value = u.name
    phone.value = u.phone ?? ''
    avatarUrl.value = u.avatarUrl ?? null
    playerLevel.value = u.playerLevel ?? ''
  },
  { immediate: true },
)

const saving = ref(false)
const saved = ref(false)
const errorMessage = ref<string | null>(null)

async function handlePhotoChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  errorMessage.value = null
  try {
    avatarUrl.value = await resizePhotoToDataUrl(file)
    saved.value = false
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Could not process image'
  }
}

async function handleSave() {
  saving.value = true
  saved.value = false
  errorMessage.value = null
  try {
    await updateProfile({
      name: name.value,
      phone: phone.value || null,
      avatarUrl: avatarUrl.value,
      playerLevel: (playerLevel.value || null) as PlayerLevel | null,
    })
    saved.value = true
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Failed to save profile settings')
  } finally {
    saving.value = false
  }
}

async function handleLogoutAll() {
  await logoutAll()
  await navigateTo('/')
  openLogin()
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-white">
        Account Settings
      </h1>
      <p class="mt-1 text-sm text-slate-400">
        Update your display name, contact number, and active sessions.
      </p>
    </div>

    <AppCard title="Profile Details">
      <form class="space-y-4" @submit.prevent="handleSave">
        <div
          v-if="errorMessage"
          class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
        >
          {{ errorMessage }}
        </div>

        <div class="flex flex-wrap items-center gap-4">
          <div
            class="inline-flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-700 bg-brand-500/15 text-base font-bold text-brand-300"
          >
            <img
              v-if="avatarUrl"
              :src="avatarUrl"
              :alt="name"
              class="h-full w-full object-cover"
            >
            <span v-else>{{ getInitials(name || 'U') }}</span>
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-slate-300">
              Player Photo
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <input
                ref="photoInputRef"
                type="file"
                accept="image/*"
                class="hidden"
                @change="handlePhotoChange"
              >
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                @click="photoInputRef?.click()"
              >
                <Camera class="h-3.5 w-3.5" />
                {{ avatarUrl ? 'Change Photo' : 'Upload Photo' }}
              </AppButton>
              <AppButton
                v-if="avatarUrl"
                type="button"
                variant="ghost"
                size="sm"
                @click="avatarUrl = null"
              >
                Remove
              </AppButton>
            </div>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-3">
          <AppInput id="set-name" v-model="name" label="Display Name" required />
          <AppInput
            id="set-phone"
            v-model="phone"
            label="Phone / WhatsApp"
            type="tel"
            placeholder="+91 98765 43210"
          />
          <AppSelect
            id="set-level"
            v-model="playerLevel"
            label="Players Level"
            :options="levelOptions"
          />
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <AppButton type="submit" :loading="saving">
            <Check v-if="saved" class="h-4 w-4" />
            <Save v-else class="h-4 w-4" />
            {{ saved ? 'Saved!' : 'Save Settings' }}
          </AppButton>
          <span v-if="user?.email" class="text-xs text-slate-500">
            Signed in as {{ user.email }}
          </span>
        </div>
      </form>
    </AppCard>

    <AppCard
      title="Active Devices & Security"
      subtitle="Revoke refresh tokens across all web and mobile sessions immediately."
    >
      <AppButton variant="danger" size="sm" @click="handleLogoutAll">
        <LogOut class="h-4 w-4" />
        Sign Out From All Devices
      </AppButton>
    </AppCard>
  </div>
</template>
