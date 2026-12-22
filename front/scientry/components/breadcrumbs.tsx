import Link from "next/link"
import { ChevronRight, Home } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface BreadcrumbItem {
  label: string
  /** Omit on the current page (last item). */
  href?: string
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[]
}

const linkClass = cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-7 px-2 text-xs font-normal")

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        <li className="shrink-0">
          <Link href="/" className={cn(linkClass, "px-1.5")} aria-label="Dashboard">
            <Home className="size-3.5" aria-hidden />
          </Link>
        </li>
        {items.map((item, index) => {
          const isLast = index === items.length - 1
          return (
            <li key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-1">
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              {item.href && !isLast ? (
                <Link href={item.href} className={cn(linkClass, "max-w-48 truncate")}>
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className="max-w-64 truncate px-2 text-xs font-medium"
                >
                  {item.label}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
