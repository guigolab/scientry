/**
 * PrimeVue Service - Main Export
 * 
 * This module exports all PrimeVue configuration and utilities
 * to replace the vuestic-ui service layer
 */

export { primevueGlobalConfig, default as globalConfig } from './global-config'
export { customTheme, THEME_NAMES, COLOR_THEMES } from './theme-config'
export { useTheme } from './themes'
export { iconMapping, getPrimeIcon, isPrimeIcon } from './icon-mapping'
export { useToast } from './toast'
export { useColors } from './colors'
export { useForm } from './form'

