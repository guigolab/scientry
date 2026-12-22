/**
 * Icon Mapping Utility
 * Maps vuestic-ui icon names to PrimeIcons
 * 
 * This helps transition from vuestic-ui icons to PrimeIcons
 * For custom icons (FontAwesome, Ionicons, etc.), we'll need to handle them separately
 */

export const iconMapping: Record<string, string> = {
  // Common icons
  'angle_down': 'pi-angle-down',
  'angle_up': 'pi-angle-up',
  'bell': 'pi-bell',
  'bell_slash': 'pi-bell',
  'cogs': 'pi-cog',
  'gear': 'pi-cog',
  'envelope': 'pi-envelope',
  'eye': 'pi-eye',
  'map': 'pi-map',
  'map_marker': 'pi-map-marker',
  'music': 'pi-music',
  'print': 'pi-print',
  'refresh': 'pi-refresh',
  'search': 'pi-search',
  'github': 'pi-github',
  'close': 'pi-times',
  'md_close': 'pi-times',
  'images': 'pi-image',
  'list': 'pi-list',
  'musical_notes': 'pi-music',
  'star_outline': 'pi-star',
  'grid': 'pi-th-large',
  'help': 'pi-question-circle',
  'key': 'pi-key',
  'mars': 'pi-mars',
  'venus': 'pi-venus',
  'volume_off': 'pi-volume-off',
  'volume_up': 'pi-volume-up',
  'swap_vert': 'pi-sort',
  'arrow_downward': 'pi-sort-down',
  'arrow_upward': 'pi-sort-up',
  'chevron-right': 'pi-chevron-right',
  'chevron-down': 'pi-chevron-down',
}

/**
 * FontAwesome to PrimeIcons mapping
 */
const faToPrimeMapping: Record<string, string> = {
  // Common icons
  'info-circle': 'pi-info-circle',
  'check-circle': 'pi-check-circle',
  'exclamation-triangle': 'pi-exclamation-triangle',
  'copy': 'pi-copy',
  'image': 'pi-image',
  'file-text': 'pi-file',
  'cloud-upload-alt': 'pi-cloud-upload',
  'user-edit': 'pi-user-edit',
  'user-plus': 'pi-user-plus',
  'key': 'pi-key',
  'shield-alt': 'pi-shield',
  'folder': 'pi-folder',
  'diagram-project': 'pi-sitemap',
  'tags': 'pi-tags',
  'align-left': 'pi-align-left',
  'layer-group': 'pi-th-large',
  'code': 'pi-code',
  'link': 'pi-link',
  'code-branch': 'pi-git-branch',
  'project-diagram': 'pi-sitemap',
  'filter': 'pi-filter',
  'hand-pointer': 'pi-hand-pointer',
  'chart-line': 'pi-chart-line',
  'cube': 'pi-box',
  'list-check': 'pi-list',
  'list': 'pi-list',
  'lock': 'pi-lock',
  'trash-alt': 'pi-trash',
  'file-alt': 'pi-file',
  'file-import': 'pi-file-import',
  'file-export': 'pi-file-export',
  'chart-bar': 'pi-chart-bar',
  'edit': 'pi-pencil',
  'clone': 'pi-copy',
  'arrow-left': 'pi-arrow-left',
  'arrow-right': 'pi-arrow-right',
  'circle': 'pi-circle',
  'check': 'pi-check',
  'xmark': 'pi-times',
  'house': 'pi-home',
  'shield-halved': 'pi-shield',
  'unlock': 'pi-unlock',
  'database': 'pi-database',
  'calendar': 'pi-calendar',
  'user': 'pi-user',
  'up-right-from-square': 'pi-external-link',
  'tag': 'pi-tag',
  'hashtag': 'pi-hashtag',
  'sliders-h': 'pi-sliders-h',
}

/**
 * Get PrimeIcon name from vuestic icon name or FontAwesome icon name
 * @param iconName - The icon name (vuestic-ui or FontAwesome)
 * @returns PrimeIcon class name or the original name if not found
 */
export function getPrimeIcon(iconName: string): string {
  // Check direct mapping
  if (iconMapping[iconName]) {
    return iconMapping[iconName]
  }

  // Handle FontAwesome icons (fa-*)
  if (iconName.startsWith('fa-')) {
    const faIcon = iconName.replace('fa-', '')
    if (faToPrimeMapping[faIcon]) {
      return faToPrimeMapping[faIcon]
    }
    // Fallback: return as FontAwesome class if no mapping
    return `fa fa-${faIcon}`
  }

  // Handle FontAwesome icons (fa4-*)
  if (iconName.startsWith('fa4-')) {
    const faIcon = iconName.replace('fa4-', '')
    if (faToPrimeMapping[faIcon]) {
      return faToPrimeMapping[faIcon]
    }
    // Map common FontAwesome icons to PrimeIcons
    const faMapping: Record<string, string> = {
      'angle-down': 'pi-angle-down',
      'angle-up': 'pi-angle-up',
      'bell': 'pi-bell',
      'envelope': 'pi-envelope',
      'search': 'pi-search',
      'github': 'pi-github',
      'cog': 'pi-cog',
      'cogs': 'pi-cog',
    }
    return faMapping[faIcon] || `fa fa-${faIcon}` // Fallback to FontAwesome class
  }

  // Handle Ionicons (ion-*)
  if (iconName.startsWith('ion-')) {
    const ionIcon = iconName.replace('ion-', '').replace('md-', '')
    const ionMapping: Record<string, string> = {
      'close': 'pi-times',
      'images': 'pi-image',
      'list': 'pi-list',
      'help': 'pi-question-circle',
      'key': 'pi-key',
    }
    return ionMapping[ionIcon] || iconName // Fallback to original
  }

  // Return original if no mapping found
  return iconName
}

/**
 * Check if an icon is a PrimeIcon
 */
export function isPrimeIcon(iconName: string): boolean {
  return iconName.startsWith('pi-') || iconMapping[iconName] !== undefined
}

