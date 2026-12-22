import type { ReactNode } from "react"

import { Breadcrumbs, type BreadcrumbItem } from "@/components/breadcrumbs"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"

interface PageHeaderProps {
  /** Renders the page's single `<h1>`. Omit when the page body owns its own h1 (e.g. a large entity title). */
  title?: ReactNode
  /** One-line context under the title. Ignored when `breadcrumbs` is set. */
  description?: ReactNode
  /** Replaces title/description with a breadcrumb trail (use for pages nested under a project/model). */
  breadcrumbs?: BreadcrumbItem[]
  /** Right-aligned controls: one primary action first, secondary after it. */
  actions?: ReactNode
  className?: string
}

/**
 * Sticky page header: sidebar trigger, title or breadcrumbs, actions.
 * Replaces the header markup that was copy-pasted into every page.
 */
export function PageHeader({ title, description, breadcrumbs, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 lg:px-6",
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <SidebarTrigger />
        {breadcrumbs ? (
          <Breadcrumbs items={breadcrumbs} />
        ) : (
          <div className="flex min-w-0 flex-col">
            {title && <h1 className="truncate text-lg font-semibold leading-tight">{title}</h1>}
            {description && (
              <p className="truncate text-xs text-muted-foreground">{description}</p>
            )}
          </div>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}
