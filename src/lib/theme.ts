import { useEffect, useSyncExternalStore } from 'react'

/**
 * App colour theme. Phosphor (via @abmex/ui) is dark unless the root carries
 * `.light`, so the resolved theme is always written as an explicit class.
 * `index.html` ships `class="light"` so the first paint matches the default.
 */
export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference !== 'system') return preference
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
}

export function applyTheme(theme: ResolvedTheme): void {
  const root = document.documentElement
  root.classList.toggle('light', theme === 'light')
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
}

/** Applies the preference and follows OS changes while it is 'system'. */
export function useApplyThemePreference(preference: ThemePreference): void {
  useEffect(() => {
    applyTheme(resolveTheme(preference))
    if (preference !== 'system') return
    const media = window.matchMedia(DARK_QUERY)
    const onChange = () => applyTheme(resolveTheme('system'))
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [preference])
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

const readTheme = (): ResolvedTheme =>
  document.documentElement.classList.contains('light') ? 'light' : 'dark'

/** The theme currently applied to the document (for canvases that need JS colours). */
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribe, readTheme, () => 'light')
}
