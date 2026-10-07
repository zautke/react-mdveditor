import { useEffect, useSyncExternalStore } from 'react'
import { createThemeController, type ThemeController } from '@abmex/ui/theme-toggle'
import { THEME_STORAGE_KEY } from '@/lib/theme-storage-key'

/**
 * App colour theme, delegated to the @abmex/ui theme controller. The controller
 * writes `.light`/`.dark` on <html>, tracks the OS while the preference is
 * 'system', runs the `theme-transitioning` choreography and mirrors
 * `{ pref, resolved }` to localStorage under THEME_STORAGE_KEY, which the
 * pre-paint snippet in index.html reads so the first paint is already right.
 */
export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const themeController: ThemeController = createThemeController({
  attribute: 'class',
  storageKey: THEME_STORAGE_KEY,
})

/**
 * Applies the persisted preference and transition duration. The settings state is
 * seeded from the controller, so this is a no-op on first render and only fires on
 * a real change (user action, or the sidecar disagreeing with the local mirror).
 */
export function useApplyThemePreference(preference: ThemePreference, transitionMs: number): void {
  useEffect(() => {
    document.documentElement.style.setProperty('--theme-transition-duration', `${transitionMs}ms`)
  }, [transitionMs])

  useEffect(() => {
    if (themeController.getState().preference !== preference) themeController.setPreference(preference)
  }, [preference])
}

const subscribe = (onChange: () => void) => themeController.subscribe(onChange)
const readResolved = (): ResolvedTheme => themeController.getState().resolved
const readTransitioning = (): boolean => themeController.getState().isTransitioning

/** The theme currently applied to the document (for canvases that need JS colours). */
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribe, readResolved, () => 'light')
}

/** True while `html.theme-transitioning` is set. */
export function useThemeTransitioning(): boolean {
  return useSyncExternalStore(subscribe, readTransitioning, () => false)
}
