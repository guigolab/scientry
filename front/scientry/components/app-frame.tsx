"use client"

import type { ReactNode } from "react"
import { usePathname } from "next/navigation"

import { AppSidebar } from "@/components/app-sidebar"

/** Routes that render bare (no sidebar). Mirrors the public routes in middleware.ts. */
const BARE_ROUTES = ["/login", "/unauthorized"]

/**
 * App chrome: persistent sidebar + main landmark. Mount ONCE in the root layout, inside
 * `SidebarProvider`, so the sidebar survives navigation instead of remounting per page.
 * Pages then render `<PageHeader/>` + content only (no `<AppSidebar/>`, no `min-h-screen` wrapper).
 */
export function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname()

  if (BARE_ROUTES.some((route) => pathname === route || pathname?.startsWith(`${route}/`))) {
    return <>{children}</>
  }

  return (
    <div className="flex min-h-screen w-full">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:shadow-md focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      <AppSidebar />
      <main id="main" className="min-w-0 flex-1">
        {children}
      </main>
    </div>
  )
}
