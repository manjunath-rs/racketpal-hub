export function useApi() {
  const config = useRuntimeConfig()
  const baseURL = config.public.apiBaseUrl

  const apiFetch = $fetch.create({
    baseURL,
    credentials: 'include',
  })

  type ApiRequestOptions = Parameters<typeof apiFetch>[1]

  function request<T>(path: string, options?: ApiRequestOptions): Promise<T> {
    return apiFetch<T>(path, options)
  }

  return {
    baseURL,
    request,
  }
}
