export type ThemeMode = 'dark' | 'light'

const STORAGE_KEY = 'racketpal_theme'

function applyThemeToDom(mode: ThemeMode) {
  if (!import.meta.client) return
  const root = document.documentElement
  root.classList.toggle('dark', mode === 'dark')
  root.dataset.theme = mode
  root.style.colorScheme = mode

  const metaTheme = document.querySelector('meta[name="theme-color"]')
  if (metaTheme) {
    metaTheme.setAttribute('content', mode === 'dark' ? '#060d14' : '#f2f7f4')
  }
}

export function useTheme() {
  const theme = useState<ThemeMode>('racketpal-theme', () => 'dark')
  const initialized = useState<boolean>('racketpal-theme-init', () => false)

  function setTheme(mode: ThemeMode) {
    theme.value = mode
    if (import.meta.client) {
      try {
        localStorage.setItem(STORAGE_KEY, mode)
      } catch {
        // ignore storage quota / privacy mode errors
      }
      applyThemeToDom(mode)
    }
  }

  function toggleTheme() {
    setTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  function initTheme() {
    if (!import.meta.client || initialized.value) return
    initialized.value = true

    let resolved: ThemeMode = 'dark'
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved === 'light' || saved === 'dark') {
        resolved = saved
      }
    } catch {
      // fallback to dark
    }

    theme.value = resolved
    applyThemeToDom(resolved)

    window.addEventListener('storage', (event) => {
      if (event.key !== STORAGE_KEY) return
      if (event.newValue === 'light' || event.newValue === 'dark') {
        theme.value = event.newValue
        applyThemeToDom(event.newValue)
      }
    })
  }

  const isDark = computed(() => theme.value === 'dark')

  return {
    theme,
    isDark,
    setTheme,
    toggleTheme,
    initTheme,
  }
}
