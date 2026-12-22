const STORAGE_KEY = 'racketpal:guest_tokens'

function readTokenMapFromStorage(): Record<string, string> {
  if (!import.meta.client) return {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return typeof parsed === 'object' && parsed !== null ? parsed : {}
  } catch {
    return {}
  }
}

function writeTokenMapToStorage(map: Record<string, string>) {
  if (!import.meta.client) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function useGuestToken() {
  const { request } = useApi()
  const tokenMap = useState<Record<string, string>>('guest:tokens', () => ({}))
  const hydrated = useState<boolean>('guest:tokensHydrated', () => false)

  if (import.meta.client && !hydrated.value) {
    tokenMap.value = readTokenMapFromStorage()
    hydrated.value = true
  }

  function getGuestToken(sessionId: string): string | null {
    return tokenMap.value[sessionId] ?? null
  }

  function saveGuestToken(sessionId: string, token: string) {
    const next = { ...tokenMap.value, [sessionId]: token }
    tokenMap.value = next
    writeTokenMapToStorage(next)
  }

  function getGuestHeaders(sessionId?: string): Record<string, string> {
    if (!sessionId) return {}
    const token = getGuestToken(sessionId)
    return token ? { 'X-Guest-Token': token } : {}
  }

  async function claimAllStoredTokens() {
    const map = import.meta.client ? { ...readTokenMapFromStorage(), ...tokenMap.value } : tokenMap.value
    const tokens = Object.values(map).filter(Boolean)
    if (tokens.length === 0) return 0
    try {
      const res = await request<{ claimedCount: number }>('/auth/claim-guest', {
        method: 'POST',
        body: { guestTokens: tokens },
      })
      tokenMap.value = {}
      writeTokenMapToStorage({})
      return res.claimedCount
    } catch {
      return 0
    }
  }

  return {
    getGuestToken,
    saveGuestToken,
    getGuestHeaders,
    claimAllStoredTokens,
  }
}
