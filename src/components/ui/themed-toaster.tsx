import { Toaster } from 'sonner'
import { useUserSettings } from '@/lib/user-settings'
import { useApplyThemePreference, useResolvedTheme } from '@/lib/theme'

/** Writes the persisted theme preference onto <html> and themes the toasts to match. */
export function ThemedToaster() {
  const { settings } = useUserSettings()
  useApplyThemePreference(settings.theme, settings.themeTransitionMs)
  return <Toaster position="bottom-right" theme={useResolvedTheme()} richColors closeButton />
}
