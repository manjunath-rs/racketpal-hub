export type AuthModalMode = 'login' | 'register'

export function useLoginModal() {
  const isOpen = useState<boolean>('auth:modalOpen', () => false)
  const mode = useState<AuthModalMode>('auth:modalMode', () => 'login')
  const redirectTo = useState<string | null>('auth:modalRedirect', () => null)

  function openLogin(nextRedirect?: string | null) {
    mode.value = 'login'
    redirectTo.value = nextRedirect ?? null
    isOpen.value = true
  }

  function openRegister(nextRedirect?: string | null) {
    mode.value = 'register'
    redirectTo.value = nextRedirect ?? null
    isOpen.value = true
  }

  function close() {
    isOpen.value = false
    redirectTo.value = null
  }

  return {
    isOpen,
    mode,
    redirectTo,
    openLogin,
    openRegister,
    close,
  }
}
