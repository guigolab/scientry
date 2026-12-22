"use client"

import * as React from "react"

const THRESHOLDS = {
  xs: 0,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1440,
} as const

export type Breakpoints = {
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
  /** Phones / narrow tablets — records table is not a realistic target (§22.8). */
  isPhone: boolean
  width: number
  height: number
}

function compute(width: number, height: number): Breakpoints {
  return {
    xs: width >= THRESHOLDS.xs && width < THRESHOLDS.sm,
    sm: width >= THRESHOLDS.sm && width < THRESHOLDS.md,
    md: width >= THRESHOLDS.md && width < THRESHOLDS.lg,
    lg: width >= THRESHOLDS.lg && width < THRESHOLDS.xl,
    xl: width >= THRESHOLDS.xl,
    smUp: width >= THRESHOLDS.sm,
    smDown: width < THRESHOLDS.md,
    mdUp: width >= THRESHOLDS.md,
    mdDown: width < THRESHOLDS.lg,
    lgUp: width >= THRESHOLDS.lg,
    lgDown: width < THRESHOLDS.xl,
    xlUp: width >= THRESHOLDS.xl,
    isPhone: width < THRESHOLDS.md,
    width,
    height,
  }
}

/**
 * Vue-parity breakpoint helpers (`useBreakpoints`). Prefer these over a single
 * `useIsMobile` boolean when layout decisions need laptop vs tablet vs phone.
 */
export function useBreakpoints(): Breakpoints {
  const [state, setState] = React.useState<Breakpoints>(() =>
    typeof window === "undefined"
      ? compute(1024, 768)
      : compute(window.innerWidth, window.innerHeight)
  )

  React.useEffect(() => {
    const onResize = () => setState(compute(window.innerWidth, window.innerHeight))
    onResize()
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])

  return state
}
