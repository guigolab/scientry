"use client"

import Link from "next/link"
import useSWR from "swr"
import { Activity, ArrowRight, Clock, Database, FileText, FolderOpen, History, Users } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatRoleLabel } from "@/lib/permissions"
import {
  dashboardProjectsFetcher,
  dashboardProjectsKey,
  dashboardUsersFetcher,
  dashboardUsersKey,
  recentActivityFetcher,
  recentActivityKey,
  recentAuditLogsFetcher,
  recentAuditLogsKey,
} from "@/lib/swr-config"

function formatTimeAgo(dateString: string | { $date: string } | undefined): string {
  if (!dateString) return "N/A"
  let date: Date
  try {
    if (typeof dateString === "object" && dateString !== null && "$date" in dateString) {
      const timestamp = typeof dateString.$date === "string" ? parseInt(dateString.$date) : dateString.$date
      date = new Date(timestamp)
    } else if (typeof dateString === "string") {
      date = new Date(dateString)
    } else {
      return "N/A"
    }
  } catch {
    return "N/A"
  }

  const now = new Date()
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (diffInSeconds < 60) return "Just now"
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`
  return `${Math.floor(diffInSeconds / 86400)}d ago`
}

function getRoleSeverity(role: string): "default" | "secondary" | "destructive" | "outline" {
  const severityMap: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    admin: "destructive",
    project_manager: "secondary",
    data_manager: "outline",
    researcher: "default",
  }
  return severityMap[role] || "default"
}

function getActionColor(action: string): "default" | "secondary" | "destructive" | "outline" {
  const colorMap: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    create: "default",
    update: "secondary",
    delete: "destructive",
    archive: "outline",
    unarchive: "outline",
  }
  return colorMap[action] || "default"
}

function getActivityIcon(type: string) {
  const iconMap: Record<string, React.ReactNode> = {
    record: <Database className="size-4" />,
    model: <FileText className="size-4" />,
    project: <FolderOpen className="size-4" />,
    protocol: <FileText className="size-4" />,
    image: <Activity className="size-4" />,
  }
  return iconMap[type] || <Activity className="size-4" />
}

function WidgetCardSkeleton({ title, icon }: { title: string; icon: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">{icon}</div>
          <CardTitle className="text-base">{title}</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />
        ))}
      </CardContent>
    </Card>
  )
}

/**
 * Researcher "Recent Activity" widget — flattened audit logs across the researcher's own
 * projects. Reuses `dashboardProjectsKey` (already fetched by `ProjectsWidget`) to avoid a
 * duplicate projects request, then derives its own `recentActivityKey` for the activity feed.
 */
export function RecentActivityWidget({ userRole, userName }: { userRole: string; userName: string }) {
  const { data: projectsResponse } = useSWR(
    dashboardProjectsKey(userRole, userName),
    dashboardProjectsFetcher,
    { suspense: true }
  )
  const projectIds = projectsResponse.data.map((p) => p.project_id)
  const { data: recentActivity } = useSWR(recentActivityKey(projectIds), recentActivityFetcher, {
    suspense: true,
  })

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10">
            <Clock className="size-5 text-blue-700 dark:text-blue-400" />
          </div>
          <CardTitle className="text-base">Recent Activity</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {recentActivity.length > 0 ? (
          <div className="space-y-3">
            {recentActivity.map((activity, index) => (
              <div
                key={activity.id || index}
                className="flex items-start gap-3 rounded-lg bg-muted p-3 transition hover:bg-muted/80"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted-foreground/10">
                  {getActivityIcon(activity.document_type)}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">{activity.action}</p>
                  <p className="text-xs text-muted-foreground">{formatTimeAgo(activity.timestamp)}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
            <Activity className="size-8" />
            <p className="text-sm">No recent activity</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function RecentActivityWidgetSkeleton() {
  return <WidgetCardSkeleton title="Recent Activity" icon={<Clock className="size-5 text-blue-700 dark:text-blue-400" />} />
}

/** Admin "Recent Audit Logs" widget. */
export function AuditLogsWidget() {
  const { data: auditLogs } = useSWR(recentAuditLogsKey(), recentAuditLogsFetcher, { suspense: true })

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-yellow-500/10">
              <History className="size-5 text-yellow-700 dark:text-yellow-400" />
            </div>
            <CardTitle className="text-base">Recent Audit Logs</CardTitle>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/audit-logs" aria-label="Open audit logs">
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {auditLogs.length > 0 ? (
          <div className="space-y-3">
            {auditLogs.map((log, index) => (
              <div
                key={log.id || `audit-log-${index}`}
                className="flex items-start gap-3 rounded-lg bg-muted p-3 transition hover:bg-muted/80"
              >
                <Badge variant={getActionColor(log.action)} className="text-xs">
                  {log.action}
                </Badge>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{log.user}</p>
                  <p className="text-xs text-muted-foreground">{formatTimeAgo(log.timestamp)}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
            <History className="size-8" />
            <p className="text-sm">No audit logs</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function AuditLogsWidgetSkeleton() {
  return <WidgetCardSkeleton title="Recent Audit Logs" icon={<History className="size-5 text-yellow-700 dark:text-yellow-400" />} />
}

/** Admin/PM "Users" widget. Shares `dashboardUsersKey` with `UsersStatCard`. */
export function UsersWidget() {
  const { data: usersResponse } = useSWR(dashboardUsersKey(), dashboardUsersFetcher, { suspense: true })
  const users = usersResponse.data

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-500/10">
              <Users className="size-5 text-green-700 dark:text-green-400" />
            </div>
            <CardTitle className="text-base">Users</CardTitle>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/users" aria-label="Open user management">
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {users.length > 0 ? (
          <div className="space-y-3">
            {users.slice(0, 5).map((userItem) => (
              <div
                key={userItem.name}
                className="flex items-center gap-3 rounded-lg bg-muted p-3 transition hover:bg-muted/80"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                  <Users className="size-5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{userItem.name}</p>
                  <Badge variant={getRoleSeverity(userItem.role)} className="mt-1 text-xs">
                    {formatRoleLabel(userItem.role)}
                  </Badge>
                </div>
              </div>
            ))}
            {users.length > 5 && (
              <div className="pt-2 text-center">
                <Button asChild variant="ghost" size="sm" className="w-full">
                  <Link href="/admin/users">View all users</Link>
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
            <Users className="size-8" />
            <p className="text-sm">No users found</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function UsersWidgetSkeleton() {
  return <WidgetCardSkeleton title="Users" icon={<Users className="size-5 text-green-700 dark:text-green-400" />} />
}
