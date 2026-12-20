export default defineNuxtRouteMiddleware(async (to, from) => {
  if (import.meta.server) return

  const { user, initialized, fetchMe } = useAuth()
  if (!initialized.value) {
    await fetchMe()
  }

  if (!user.value) {
    const { openLogin } = useLoginModal()
    openLogin(to.fullPath)
    if (from.fullPath && from.fullPath !== to.fullPath) {
      return abortNavigation()
    }
    return navigateTo('/')
  }
})
