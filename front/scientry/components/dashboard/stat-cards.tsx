"use client"

import Link from "next/link"
import useSWR from "swr"
import { Database, FileText, FolderOpen, Users } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { dashboardUsersFetcher, dashboardUsersKey, globalLookupFetcher, globalLookupKey } from "@/lib/swr-config"

interface StatCardProps {
  icon: React.ReactNode
  value: number
  label: string
  color: "primary" | "success" | "warning" | "info"
  /** When set, the whole card is a link (stretched link on the label). */
  href?: string
}

function StatCard({ icon, value, label, color, href }: StatCardProps) {
  const colorClasses = {
    primary: "bg-primary/10 text-primary border-primary/30",
    success: "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/30",
    warning: "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500/30",
    info: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30",
  }

  return (
    <Card className={href ? "relative transition-colors hover:border-primary/50 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring" : undefined}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {href ? (
            <Link href={href} className="outline-none after:absolute after:inset-0">
              {label}
            </Link>
          ) : (
            label
          )}
        </CardTitle>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg border ${colorClasses[color]}`}>
          {icon}
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold tabular-nums">{value}</div>
      </CardContent>
    </Card>
  )
}

/**
 * Top-line counts widget — a single `GET /api/lookup` call (global, unscoped, matching the Vue
 * dashboard). Rendered inside its own `<Suspense>` boundary in `app/page.tsx` so it can appear
 * independently of the (potentially slower) projects grid / sidebar widgets.
 */
export function StatCards() {
  const { data: lookup } = useSWR(globalLookupKey(), globalLookupFetcher, { suspense: true })

  return (
    <>
      <StatCard icon={<FolderOpen className="size-5" />} value={lookup.projects} label="Projects" color="primary" href="/projects" />
      <StatCard icon={<Database className="size-5" />} value={lookup.models} label="Models" color="info" />
      <StatCard icon={<FileText className="size-5" />} value={lookup.records} label="Records" color="success" />
    </>
  )
}

/**
 * Admin-only "Users" stat card. Shares `dashboardUsersKey()` with the sidebar Users widget so the
 * two never issue duplicate requests, but streams in its own boundary since it can resolve
 * independently of the other stats.
 */
export function UsersStatCard() {
  const { data: usersResponse } = useSWR(dashboardUsersKey(), dashboardUsersFetcher, { suspense: true })

  return (
    <StatCard icon={<Users className="size-5" />} value={usersResponse.total} label="Users" color="warning" href="/admin/users" />
  )
}

export function StatCardSkeleton() {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div className="h-4 w-16 animate-pulse rounded bg-muted" />
        <div className="h-10 w-10 animate-pulse rounded-lg bg-muted" />
      </CardHeader>
      <CardContent>
        <div className="h-7 w-12 animate-pulse rounded bg-muted" />
      </CardContent>
    </Card>
  )
}
