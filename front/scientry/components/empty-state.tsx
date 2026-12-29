"use client"

import type { LucideIcon } from "lucide-react"
import { AlertTriangle, Database, FilterX, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type EmptyStateVariant = "no-data" | "no-results" | "no-permission" | "failed"

type EmptyStateAction = {
  label: string
  onClick: () => void
  disabled?: boolean
}

const VARIANT_DEFAULTS: Record<
  EmptyStateVariant,
  { icon: LucideIcon; toneClass: string; iconWrapClass: string }
> = {
  "no-data": {
    icon: Database,
    toneClass: "border-dashed",
    iconWrapClass: "bg-muted text-muted-foreground",
  },
  "no-results": {
    icon: FilterX,
    toneClass: "border-border bg-muted/30",
    iconWrapClass: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  "no-permission": {
    icon: ShieldAlert,
    toneClass: "border-destructive/30 bg-destructive/5",
    iconWrapClass: "bg-destructive/10 text-destructive",
  },
  failed: {
    icon: AlertTriangle,
    toneClass: "border-destructive/30 bg-destructive/5",
    iconWrapClass: "bg-destructive/10 text-destructive",
  },
}

interface EmptyStateProps {
  variant: EmptyStateVariant
  title: string
  description?: string
  icon?: LucideIcon
  primaryAction?: EmptyStateAction
  secondaryAction?: EmptyStateAction
  className?: string
}

/**
 * Reusable empty-state primitive (§22.1). Variants are visually distinct because they
 * call for different responses: create data, clear filters, or ask for access.
 */
export function EmptyState({
  variant,
  title,
  description,
  icon,
  primaryAction,
  secondaryAction,
  className,
}: EmptyStateProps) {
  const defaults = VARIANT_DEFAULTS[variant]
  const Icon = icon || defaults.icon

  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border px-6 py-12 text-center",
        defaults.toneClass,
        className
      )}
    >
      <div
        className={cn(
          "flex size-14 items-center justify-center rounded-full",
          defaults.iconWrapClass
        )}
      >
        <Icon className="size-7" aria-hidden />
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {(primaryAction || secondaryAction) && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {primaryAction ? (
            <Button
              onClick={primaryAction.onClick}
              disabled={primaryAction.disabled}
              size="sm"
            >
              {primaryAction.label}
            </Button>
          ) : null}
          {secondaryAction ? (
            <Button
              variant="outline"
              onClick={secondaryAction.onClick}
              disabled={secondaryAction.disabled}
              size="sm"
            >
              {secondaryAction.label}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  )
}

/** A list that could not be loaded must not look like an empty one. */
export function LoadFailed({ what, onRetry, className }: { what: string; onRetry: () => void; className?: string }) {
  return (
    <EmptyState
      variant="failed"
      title={`Couldn't load ${what}`}
      description="The request failed, so nothing can be shown here right now."
      primaryAction={{ label: "Try again", onClick: onRetry }}
      className={className}
    />
  )
}
