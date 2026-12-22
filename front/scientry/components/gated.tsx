"use client"

import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

type GatedProps = {
  /** When false and no disableReason, render nothing (wrong role). */
  allowed: boolean
  /**
   * When set and allowed would otherwise be true except for a contextual reason
   * (e.g. archived), show children disabled with this tooltip.
   * Prefer hide for wrong role; disable+tooltip for archived.
   */
  disabledReason?: string | null
  children: ReactNode
}

/**
 * Hide write controls when the role never allows them.
 * When `disabledReason` is set (e.g. archived), show the control disabled with a tooltip.
 */
export function Gated({ allowed, disabledReason, children }: GatedProps) {
  if (!allowed) {
    return null
  }

  if (disabledReason) {
    const child = isValidElement(children)
      ? cloneElement(children as ReactElement<{ disabled?: boolean }>, {
          disabled: true,
        })
      : children

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex">{child}</span>
        </TooltipTrigger>
        <TooltipContent>{disabledReason}</TooltipContent>
      </Tooltip>
    )
  }

  return <>{children}</>
}
