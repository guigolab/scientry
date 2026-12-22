import { ref, onMounted, onUnmounted, computed } from 'vue'

interface Breakpoints {
  xs: boolean
  sm: boolean
  md: boolean
  lg: boolean
  xl: boolean
  smUp: boolean
  smDown: boolean
  mdUp: boolean
  mdDown: boolean
  lgUp: boolean
  lgDown: boolean
  xlUp: boolean
  width: number
  height: number
}

export function useBreakpoints() {
  const windowWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1024)
  const windowHeight = ref(typeof window !== 'undefined' ? window.innerHeight : 768)

  // Breakpoint thresholds (matching Vuestic UI config)
  const thresholds = {
    xs: 0,
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1440,
  }

  const updateDimensions = () => {
    if (typeof window !== 'undefined') {
      windowWidth.value = window.innerWidth
      windowHeight.value = window.innerHeight
    }
  }

  // Exact breakpoint matches
  const xs = computed(() => windowWidth.value >= thresholds.xs && windowWidth.value < thresholds.sm)
  const sm = computed(() => windowWidth.value >= thresholds.sm && windowWidth.value < thresholds.md)
  const md = computed(() => windowWidth.value >= thresholds.md && windowWidth.value < thresholds.lg)
  const lg = computed(() => windowWidth.value >= thresholds.lg && windowWidth.value < thresholds.xl)
  const xl = computed(() => windowWidth.value >= thresholds.xl)

  // Up/Down helpers
  const smUp = computed(() => windowWidth.value >= thresholds.sm)
  const smDown = computed(() => windowWidth.value < thresholds.md)
  const mdUp = computed(() => windowWidth.value >= thresholds.md)
  const mdDown = computed(() => windowWidth.value < thresholds.lg)
  const lgUp = computed(() => windowWidth.value >= thresholds.lg)
  const lgDown = computed(() => windowWidth.value < thresholds.xl)
  const xlUp = computed(() => windowWidth.value >= thresholds.xl)

  onMounted(() => {
    if (typeof window !== 'undefined') {
      updateDimensions()
      window.addEventListener('resize', updateDimensions)
    }
  })

  onUnmounted(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', updateDimensions)
    }
  })

  return {
    xs,
    sm,
    md,
    lg,
    xl,
    smUp,
    smDown,
    mdUp,
    mdDown,
    lgUp,
    lgDown,
    xlUp,
    width: windowWidth,
    height: windowHeight,
  }
}

