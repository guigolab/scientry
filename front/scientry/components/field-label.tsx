"use client"

import { humanizeKey } from "@/lib/humanize"
import { cn } from "@/lib/utils"

interface FieldLabelProps {
  fieldKey: string
  /** Compact inline variant for table headers. */
  compact?: boolean
}

/**
 * Humanised field label with the raw key as secondary text (§22.9): the key is what TSV files and filters use.
 */
export function FieldLabel({ fieldKey, compact = false }: FieldLabelProps) {
  return (
    <span className={cn("inline-flex flex-col", compact ? "items-start gap-0 text-left" : "gap-0.5")}>
      <span className={cn(compact && "leading-tight")}>{humanizeKey(fieldKey)}</span>
      <span className={cn("font-normal text-muted-foreground font-mono", compact ? "text-[10px] leading-tight" : "text-xs")}>
        {fieldKey}
      </span>
    </span>
  )
}
