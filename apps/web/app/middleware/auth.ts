export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return

  const { user, initialized, fetchMe } = useAuth()
  if (!initialized.value) {
    await fetchMe()
  }

  if (!user.value) {
    return navigateTo({
      path: '/login',
      query: { redirect: to.fullPath },
    })
  }
})
