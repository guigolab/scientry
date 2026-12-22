import { customTheme } from './theme-config'

/**
 * PrimeVue Global Configuration
 * This replaces the vuestic-ui global-config.ts
 * 
 * Note: Component defaults in PrimeVue 4 are typically set per-component
 * or using the defaultProps API. This config focuses on theme and global options.
 */
export const primevueGlobalConfig = {
  theme: {
    preset: customTheme,
    options: {
      prefix: 'p',
      darkModeSelector: '.dark-mode',
      cssLayer: false,
      // Ripple effect (can be disabled if not needed)
      ripple: true,
      // Input style - can be 'outlined' or 'filled'
      inputStyle: 'outlined',
    }
  }
}

export default primevueGlobalConfig

