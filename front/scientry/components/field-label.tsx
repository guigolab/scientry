"use client"

import { humanizeKey } from "@/lib/humanize"
import { cn } from "@/lib/utils"

interface FieldLabelProps {
  fieldKey: string
  /** Optional override for the humanised primary label. */
  label?: string
  className?: string
  /** Show the raw key underneath (default true). */
  showKey?: boolean
  /** Compact inline variant for table headers. */
  compact?: boolean
}

/**
 * Humanised field label with the raw key as secondary text (§22.9).
 */
export function FieldLabel({
  fieldKey,
  label,
  className,
  showKey = true,
  compact = false,
}: FieldLabelProps) {
  const primary = label || humanizeKey(fieldKey)
  const showSecondary = showKey && primary.replace(/\s+/g, "_").toLowerCase() !== fieldKey.toLowerCase()

  if (compact) {
    return (
      <span className={cn("inline-flex flex-col items-start gap-0 text-left", className)}>
        <span className="leading-tight">{primary}</span>
        {showSecondary ? (
          <span className="text-[10px] font-normal text-muted-foreground font-mono leading-tight">
            {fieldKey}
          </span>
        ) : (
          // Always expose the raw key for TSV/filter fidelity even when it matches the label
          <span className="text-[10px] font-normal text-muted-foreground font-mono leading-tight">
            {fieldKey}
          </span>
        )}
      </span>
    )
  }

  return (
    <span className={cn("inline-flex flex-col gap-0.5", className)}>
      <span>{primary}</span>
      {showKey ? (
        <span className="text-xs font-normal text-muted-foreground font-mono">{fieldKey}</span>
      ) : null}
    </span>
  )
}
