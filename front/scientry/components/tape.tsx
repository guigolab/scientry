import type { CSSProperties, ReactNode } from "react"
import { cn } from "@/lib/utils"
import type { TapeColor } from "@/lib/tape"

export const tapeVar = (color: TapeColor) => ({ "--c": `var(--tape-${color})` }) as CSSProperties

interface TapeProps {
  color: TapeColor
  size?: "sm" | "md" | "lg"
  /** Stagger index for the unroll entrance; omit for no animation. */
  unroll?: number
  className?: string
  children: ReactNode
}

/** A model's label: condensed caps on a strip of its tape colour with a torn right edge. */
export function Tape({ color, size = "md", unroll, className, children }: TapeProps) {
  return (
    <span
      className={cn(
        "tape",
        size === "sm" && "tape-sm",
        size === "lg" && "tape-lg",
        color === "white" && "tape-white",
        unroll !== undefined && "tape-unroll",
        className
      )}
      style={{ ...tapeVar(color), ...(unroll !== undefined ? ({ "--i": unroll } as CSSProperties) : null) }}
    >
      {children}
    </span>
  )
}

export function TapeSwatch({ color, className }: { color: TapeColor; className?: string }) {
  return <span aria-hidden className={cn("tape-swatch", className)} style={tapeVar(color)} />
}
