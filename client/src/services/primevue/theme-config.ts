import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

/**
 * PrimeVue Theme Configuration
 * Custom theme based on the existing vuestic-ui color palette
 */
export const customTheme = definePreset(Aura, {
  semantic: {
    colorScheme: {
      light: {
        // Neutral, data-focused primary - subtle blue-gray for professional look
        primaryColor: '#475569',      // slate-600 - neutral, professional
        secondaryColor: '#64748b',    // slate-500 - complements primary
        
        // Semantic Colors - muted, data-friendly
        successColor: '#059669',      // emerald-600 - clear but not distracting
        infoColor: '#0284c7',          // sky-600 - informative, professional
        warningColor: '#d97706',       // amber-600 - attention without harshness
        dangerColor: '#dc2626',        // red-600 - clear but not alarming
        
        // Surface Colors - optimized for data visualization
        surface0: '#ffffff',           // Pure white for maximum contrast
        surface50: '#f8fafc',          // slate-50 - subtle background
        surface100: '#f1f5f9',         // slate-100 - element background
        surface200: '#e2e8f0',         // slate-200 - borders and dividers
        
        // Text Colors - high contrast for readability
        textColor: '#0f172a',          // slate-900 - maximum readability
        textHoverColor: '#475569',     // slate-600 - hover state
        textMutedColor: '#64748b',     // slate-500 - secondary text
        
        // Border Colors
        borderColor: '#cbd5e1',        // slate-300 - subtle borders
        focusRingColor: '#475569',     // slate-600 - focus indicator
        
        // Link Color
        linkColor: '#0284c7',          // sky-600 - clear but professional
        
        // Hover Color
        hoverColor: '#f1f5f9',         // slate-100 - subtle hover
      },
      dark: {
        // Dark mode - optimized for data-intensive work
        primaryColor: '#94a3b8',       // slate-400 - lighter for dark bg
        secondaryColor: '#cbd5e1',     // slate-300 - complements primary
        
        // Semantic Colors - adjusted for dark mode
        successColor: '#10b981',       // emerald-500 - brighter for dark
        infoColor: '#0ea5e9',          // sky-500 - brighter for dark
        warningColor: '#f59e0b',       // amber-500 - brighter for dark
        dangerColor: '#ef4444',        // red-500 - brighter for dark
        
        // Surface Colors - dark theme optimized
        surface0: '#0f172a',           // slate-900 - dark background
        surface50: '#1e293b',          // slate-800 - elevated surfaces
        surface100: '#334155',          // slate-700 - element background
        surface200: '#475569',         // slate-600 - borders
        
        // Text Colors - high contrast for dark mode
        textColor: '#f8fafc',          // slate-50 - maximum readability
        textHoverColor: '#cbd5e1',     // slate-300 - hover state
        textMutedColor: '#94a3b8',     // slate-400 - secondary text
        
        // Border Colors
        borderColor: '#475569',        // slate-600 - visible but subtle
        focusRingColor: '#94a3b8',     // slate-400 - focus indicator
        
        // Link Color
        linkColor: '#0ea5e9',          // sky-500 - clear in dark mode
        
        // Hover Color
        hoverColor: '#1e293b',         // slate-800 - subtle hover
      }
    }
  },
  options: {
    prefix: 'p',
    darkModeSelector: '.dark-mode',
    cssLayer: false
  }
})

/**
 * Theme names matching the existing theme system
 */
export const THEME_NAMES = {
  LIGHT: 'light',
  ORIGINAL: 'original',
  DARK: 'dark',
  SEMI_DARK: 'semi-dark',
} as const

/**
 * Theme color configuration type
 */
export type ColorTheme = {
  name: (typeof THEME_NAMES)[keyof typeof THEME_NAMES]
  colors: {
    primary: string
    secondary: string
    success: string
    info: string
    danger: string
    warning: string
    backgroundElement?: string
  }
}

/**
 * Theme color configurations
 * Maps to the existing COLOR_THEMES from themes.ts
 */
export const COLOR_THEMES: ColorTheme[] = [
  {
    name: THEME_NAMES.LIGHT,
    colors: {
      primary: '#475569',      // slate-600 - neutral, professional
      secondary: '#64748b',    // slate-500
      success: '#059669',      // emerald-600
      info: '#0284c7',          // sky-600
      danger: '#dc2626',        // red-600
      warning: '#d97706',       // amber-600
      backgroundElement: '#f1f5f9' // slate-100
    },
  },
  {
    name: THEME_NAMES.DARK,
    colors: {
      primary: '#94a3b8',       // slate-400
      secondary: '#cbd5e1',     // slate-300
      success: '#10b981',       // emerald-500
      info: '#0ea5e9',          // sky-500
      danger: '#ef4444',        // red-500
      warning: '#f59e0b',       // amber-500
    },
  },
  {
    name: THEME_NAMES.SEMI_DARK,
    colors: {
      primary: '#6F92DA',
      secondary: '#A8AEBA',
      success: '#3d9209',
      info: '#2c82e0',
      danger: '#e42222',
      warning: '#ffd43a',
    },
  },
  {
    name: THEME_NAMES.ORIGINAL,
    colors: {
      primary: '#6EDC7D',
      secondary: '#A8AEBA',
      success: '#76E18D',
      info: '#2c82e0',
      danger: '#e34b4a',
      warning: '#ffc200',
    },
  },
]

