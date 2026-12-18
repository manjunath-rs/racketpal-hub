let activeRefreshPromise: Promise<boolean> | null = null

export interface ApiErrorShape {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
}

export function extractApiError(err: unknown, fallback = 'Something went wrong'): string {
  if (typeof err === 'object' && err !== null) {
    const maybeData = (err as { data?: ApiErrorShape }).data
    if (maybeData?.error?.message) return maybeData.error.message
    const maybeMessage = (err as { message?: string }).message
    if (maybeMessage && !maybeMessage.startsWith('[')) return maybeMessage
  }
  return fallback
}

export function useApi() {
  const config = useRuntimeConfig()
  const baseURL = config.public.apiBaseUrl

  const apiFetch = $fetch.create({
    baseURL,
    credentials: 'include',
  })

  type ApiRequestOptions = Parameters<typeof apiFetch>[1]

  async function tryRefreshSession(): Promise<boolean> {
    if (!activeRefreshPromise) {
      activeRefreshPromise = apiFetch('/auth/refresh', { method: 'POST', body: {} })
        .then(() => true)
        .catch(() => false)
        .finally(() => {
          activeRefreshPromise = null
        })
    }
    return activeRefreshPromise
  }

  async function request<T>(
    path: string,
    options?: ApiRequestOptions,
    skipAuthRefresh = false,
  ): Promise<T> {
    try {
      return await apiFetch<T>(path, options)
    } catch (err: unknown) {
      const status = (err as { status?: number; response?: { status?: number } })?.status ??
        (err as { response?: { status?: number } })?.response?.status
      const isAuthPath = path.startsWith('/auth/login') ||
        path.startsWith('/auth/register') ||
        path.startsWith('/auth/refresh')

      if (status === 401 && !skipAuthRefresh && !isAuthPath && import.meta.client) {
        const refreshed = await tryRefreshSession()
        if (refreshed) {
          return apiFetch<T>(path, options)
        }
      }
      throw err
    }
  }

  return {
    baseURL,
    request,
    extractApiError,
  }
}
