import type { PlayerLevel, UserRole } from '@racketpal/shared'

export interface AuthUserProfile {
  id: string
  name: string
  email: string | null
  phone: string | null
  address: string | null
  avatarUrl: string | null
  playerLevel: PlayerLevel | null
  role: UserRole
  hasPassword?: boolean
  defaultPaymentUpi: string | null
  defaultPaymentNote: string | null
  createdAt: string
}

interface AuthTokenResponse {
  accessToken: string
  refreshToken: string
  expiresIn: string
  user: AuthUserProfile
  unreadNotificationCount?: number
}

export function useAuth() {
  const { request } = useApi()

  const user = useState<AuthUserProfile | null>('auth:user', () => null)
  const unreadNotificationCount = useState<number>('auth:unreadCount', () => 0)
  const initialized = useState<boolean>('auth:initialized', () => false)

  const isAuthenticated = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.role === 'admin')

  async function fetchMe(force = false) {
    if (initialized.value && !force) return user.value
    try {
      const data = await request<{
        user: AuthUserProfile
        unreadNotificationCount: number
      }>('/auth/me')
      user.value = data.user
      unreadNotificationCount.value = data.unreadNotificationCount
    } catch {
      user.value = null
      unreadNotificationCount.value = 0
    } finally {
      initialized.value = true
    }
    return user.value
  }

  async function login(payload: { email: string; password: string }) {
    const data = await request<AuthTokenResponse>('/auth/login', {
      method: 'POST',
      body: payload,
    })
    user.value = data.user
    unreadNotificationCount.value = data.unreadNotificationCount ?? 0
    initialized.value = true
    const { claimAllStoredTokens } = useGuestToken()
    await claimAllStoredTokens()
    return data.user
  }

  async function register(payload: {
    name: string
    email: string
    password: string
    phone?: string
  }) {
    const data = await request<AuthTokenResponse>('/auth/register', {
      method: 'POST',
      body: payload,
    })
    user.value = data.user
    unreadNotificationCount.value = data.unreadNotificationCount ?? 0
    initialized.value = true
    const { claimAllStoredTokens } = useGuestToken()
    await claimAllStoredTokens()
    return data.user
  }

  async function logout() {
    try {
      await request('/auth/logout', { method: 'POST' }, true)
    } finally {
      user.value = null
      unreadNotificationCount.value = 0
      initialized.value = true
    }
  }

  async function logoutAll() {
    try {
      await request('/auth/logout-all', { method: 'POST' }, true)
    } finally {
      user.value = null
      unreadNotificationCount.value = 0
      initialized.value = true
    }
  }

  async function updateProfile(payload: {
    name?: string
    phone?: string | null
    address?: string | null
    avatarUrl?: string | null
    playerLevel?: PlayerLevel | null
    defaultPaymentUpi?: string | null
    defaultPaymentNote?: string | null
  }) {
    const data = await request<{ user: AuthUserProfile }>('/auth/me', {
      method: 'PATCH',
      body: payload,
    })
    user.value = data.user
    return data.user
  }

  async function changePassword(payload: {
    currentPassword?: string
    newPassword: string
    confirmPassword: string
  }) {
    const data = await request<AuthTokenResponse & { ok: boolean }>('/auth/change-password', {
      method: 'POST',
      body: payload,
    })
    user.value = data.user
    return data.user
  }

  return {
    user,
    unreadNotificationCount,
    initialized,
    isAuthenticated,
    isAdmin,
    fetchMe,
    login,
    register,
    logout,
    logoutAll,
    updateProfile,
    changePassword,
  }
}
