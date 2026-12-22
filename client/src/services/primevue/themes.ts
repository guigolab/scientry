import { ref, computed } from 'vue'
import { COLOR_THEMES, THEME_NAMES, type ColorTheme } from './theme-config'

type ThemeValue = (typeof THEME_NAMES)[keyof typeof THEME_NAMES]

const themeNameRef = ref<ThemeValue>(THEME_NAMES.LIGHT)

const normalizeThemeName = (themeName: string): ThemeValue => {
  const normalized = themeName.toLowerCase()
  const matches = Object.values(THEME_NAMES).find((name) => name === normalized)
  return matches ?? THEME_NAMES.LIGHT
}

/**
 * Theme composable for PrimeVue
 * Replaces the vuestic-ui themes.ts functionality
 * 
 * Note: PrimeVue theme switching works differently than vuestic-ui.
 * This composable maintains the same API for compatibility during migration.
 */
export function useTheme() {
  const setTheme = (themeName: string) => {
    const normalizedName = normalizeThemeName(themeName)
    themeNameRef.value = normalizedName
    const theme = COLOR_THEMES.find((theme: ColorTheme) => theme.name === normalizedName)

    if (!theme) {
      throw new Error('Theme not found')
    }

    // Apply theme colors via CSS variables
    // PrimeVue uses CSS variables for theming
    const root = document.documentElement
    
    // Set CSS custom properties for the theme
    if (theme.colors.primary) {
      root.style.setProperty('--p-primary-color', theme.colors.primary)
    }
    if (theme.colors.secondary) {
      root.style.setProperty('--p-secondary-color', theme.colors.secondary)
    }
    if (theme.colors.success) {
      root.style.setProperty('--p-success-color', theme.colors.success)
    }
    if (theme.colors.info) {
      root.style.setProperty('--p-info-color', theme.colors.info)
    }
    if (theme.colors.warning) {
      root.style.setProperty('--p-warning-color', theme.colors.warning)
    }
    if (theme.colors.danger) {
      root.style.setProperty('--p-danger-color', theme.colors.danger)
    }

    // Handle dark mode
    if (normalizedName === THEME_NAMES.DARK || normalizedName === THEME_NAMES.SEMI_DARK) {
      document.documentElement.classList.add('dark-mode')
    } else {
      document.documentElement.classList.remove('dark-mode')
    }
  }

  const theme = computed(() => COLOR_THEMES.find((theme: ColorTheme) => theme.name === themeNameRef.value))
  
  return { 
    setTheme, 
    themeName: themeNameRef, 
    theme 
  }
}

