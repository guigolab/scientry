import { computed } from 'vue'
import { useTheme } from './themes'

/**
 * useColors composable replacement
 * Provides API-compatible helpers for theme switching
 */
export function useColors() {
  const { setTheme, themeName } = useTheme()

  const currentPresetName = computed(() => themeName.value)

  const applyPreset = (preset: string) => {
    setTheme(preset)
  }

  return {
    currentPresetName,
    applyPreset,
  }
}

export default useColors

