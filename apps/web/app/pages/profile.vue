<script setup lang="ts">
import type { PlayerLevel } from '@racketpal/shared'
import { Camera, Check, KeyRound, LogOut, Save } from 'lucide-vue-next'
import { getInitials, resizePhotoToDataUrl } from '~/utils/image'

definePageMeta({ middleware: 'auth' })

const { user, isAdmin, updateProfile, changePassword, logoutAll } = useAuth()
const { openLogin } = useLoginModal()
const { extractApiError } = useApi()

const name = ref(user.value?.name ?? '')
const phone = ref(user.value?.phone ?? '')
const address = ref(user.value?.address ?? '')
const avatarUrl = ref<string | null>(user.value?.avatarUrl ?? null)
const playerLevel = ref<string>(user.value?.playerLevel ?? '')
const photoInputRef = ref<HTMLInputElement | null>(null)

const levelOptions = [
  { label: 'Rate your level (optional)', value: '' },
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
    address.value = u.address ?? ''
    avatarUrl.value = u.avatarUrl ?? null
    playerLevel.value = u.playerLevel ?? ''
  },
  { immediate: true },
)

const saving = ref(false)
const saved = ref(false)
const errorMessage = ref<string | null>(null)

const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const passwordFormKey = ref(0)
const passwordSaving = ref(false)
const passwordSaved = ref(false)
const passwordError = ref<string | null>(null)

const requiresCurrentPassword = computed(() => user.value?.hasPassword !== false)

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
      address: address.value || null,
      avatarUrl: avatarUrl.value,
      playerLevel: (playerLevel.value || null) as PlayerLevel | null,
    })
    saved.value = true
  } catch (err) {
    errorMessage.value = extractApiError(err, 'Failed to save profile details')
  } finally {
    saving.value = false
  }
}

async function handleLogoutAll() {
  await logoutAll()
  await navigateTo('/')
  openLogin()
}

async function handlePasswordReset() {
  passwordError.value = null
  passwordSaved.value = false

  if (requiresCurrentPassword.value && !currentPassword.value) {
    passwordError.value = 'Please enter your current password.'
    return
  }
  if (newPassword.value.length < 8) {
    passwordError.value = 'New password must be at least 8 characters.'
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    passwordError.value = 'New password and confirmation do not match.'
    return
  }

  passwordSaving.value = true
  try {
    await changePassword({
      ...(requiresCurrentPassword.value ? { currentPassword: currentPassword.value } : {}),
      newPassword: newPassword.value,
      confirmPassword: confirmPassword.value,
    })
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    passwordFormKey.value++
    passwordSaved.value = true
  } catch (err) {
    passwordError.value = extractApiError(err, 'Failed to update password')
  } finally {
    passwordSaving.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <div class="flex flex-wrap items-center gap-2.5">
        <h1 class="text-2xl font-bold text-slate-900 dark:text-white">
          My Profile
        </h1>
        <span
          :class="[
            'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
            isAdmin
              ? 'bg-emerald-500/12 text-emerald-700 ring-emerald-600/25 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30'
              : 'bg-slate-200/80 text-slate-700 ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
          ]"
        >
          {{ isAdmin ? 'Admin' : 'Player' }}
        </span>
      </div>
      <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Update your player photo, display name, contact number, self-rating, and active sessions.
      </p>
    </div>

    <AppCard title="Profile Details">
      <form class="space-y-4" @submit.prevent="handleSave">
        <div
          v-if="errorMessage"
          class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
        >
          {{ errorMessage }}
        </div>

        <div class="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)_minmax(0,1fr)] md:items-stretch">
          <!-- Column 1: Profile photo upload -->
          <div
            class="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 text-center dark:border-slate-800/80 dark:bg-surface-950/60"
          >
            <div
              class="inline-flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-emerald-500/30 bg-emerald-500/10 text-xl font-bold text-emerald-700 dark:border-slate-700 dark:bg-brand-500/15 dark:text-brand-300"
            >
              <img
                v-if="avatarUrl"
                :src="avatarUrl"
                :alt="name"
                class="h-full w-full object-cover"
              >
              <span v-else>{{ getInitials(name || 'U') }}</span>
            </div>

            <div class="space-y-0.5">
              <p class="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Player Photo
              </p>
              <p class="text-[11px] text-slate-500">
                PNG, JPG or WebP
              </p>
            </div>

            <input
              ref="photoInputRef"
              type="file"
              accept="image/*"
              class="hidden"
              @change="handlePhotoChange"
            >

            <div class="flex w-full flex-wrap items-center justify-center gap-1.5">
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                @click="photoInputRef?.click()"
              >
                <Camera class="h-3.5 w-3.5" />
                {{ avatarUrl ? 'Change' : 'Upload Photo' }}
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

          <!-- Column 2: Basic details -->
          <div class="space-y-4">
            <AppInput id="prof-name" v-model="name" label="Display Name" required />
            <AppInput
              id="prof-phone"
              v-model="phone"
              label="Phone / WhatsApp"
              type="tel"
              placeholder="+91 98765 43210"
            />
            <AppSelect
              id="prof-level"
              v-model="playerLevel"
              label="Self-Rating"
              :options="levelOptions"
            />
          </div>

          <!-- Column 3: Address section -->
          <div class="flex flex-col space-y-1.5">
            <label for="prof-address" class="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Address
            </label>
            <textarea
              id="prof-address"
              v-model="address"
              rows="6"
              maxlength="500"
              placeholder="House / Flat no, street, area, city, postal code..."
              class="w-full flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-surface-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-brand-500 dark:focus:ring-brand-500/25"
            />
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-3 border-t border-slate-200/80 pt-4 dark:border-slate-800/80">
          <AppButton type="submit" :loading="saving">
            <Check v-if="saved" class="h-4 w-4" />
            <Save v-else class="h-4 w-4" />
            {{ saved ? 'Saved!' : 'Save Profile' }}
          </AppButton>
          <span v-if="user?.email" class="text-xs text-slate-500">
            Signed in as {{ user.email }}
          </span>
        </div>
      </form>
    </AppCard>

    <AppCard
      title="Reset Password"
      :subtitle="
        requiresCurrentPassword
          ? 'Update your account password. Other active devices will be signed out for security.'
          : 'Set a password for email sign-in in addition to Google Sign-In.'
      "
    >
      <form :key="passwordFormKey" class="space-y-4" @submit.prevent="handlePasswordReset">
        <div
          v-if="passwordError"
          class="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
        >
          {{ passwordError }}
        </div>

        <div
          v-if="passwordSaved"
          class="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200"
        >
          <Check class="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>Password updated! Other active sessions have been signed out.</span>
        </div>

        <div class="grid gap-4 sm:grid-cols-3">
          <AppInput
            v-if="requiresCurrentPassword"
            id="prof-current-password"
            v-model="currentPassword"
            label="Current Password"
            type="password"
            placeholder="••••••••"
            autocomplete="current-password"
            required
          />
          <AppInput
            id="prof-new-password"
            v-model="newPassword"
            label="New Password"
            type="password"
            placeholder="Minimum 8 characters"
            autocomplete="new-password"
            required
          />
          <AppInput
            id="prof-confirm-password"
            v-model="confirmPassword"
            label="Confirm New Password"
            type="password"
            placeholder="Re-enter new password"
            autocomplete="new-password"
            required
          />
        </div>

        <AppButton type="submit" :loading="passwordSaving">
          <KeyRound class="h-4 w-4" />
          {{ requiresCurrentPassword ? 'Update Password' : 'Set Password' }}
        </AppButton>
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
