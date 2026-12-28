"use client"

import { Suspense } from "react"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { useAuth } from "@/contexts/auth-context"
import { CreateProjectDialog } from "@/components/create-project-dialog"
import { usePermissions } from "@/hooks/use-permissions"
import { formatRoleLabel } from "@/lib/permissions"
import { WidgetErrorBoundary } from "@/components/dashboard/widget-error-boundary"
import { StatsLine, StatsLineSkeleton } from "@/components/dashboard/stat-cards"
import { ProjectsWidget, ProjectsWidgetSkeleton } from "@/components/dashboard/projects-widget"
import {
  AuditLogsWidget,
  AuditLogsWidgetSkeleton,
  RecentActivityWidget,
  RecentActivityWidgetSkeleton,
  UsersWidget,
  UsersWidgetSkeleton,
} from "@/components/dashboard/sidebar-widgets"

/**
 * Dashboard shell. Each data-dependent section below is its own SWR-suspense widget (see
 * `components/dashboard/*`) wrapped in a dedicated `<Suspense>` + `<WidgetErrorBoundary>` pair,
 * so stat cards, the projects grid, and the sidebar widgets can each appear (or fail) on their
 * own schedule instead of one page-level spinner blocking everything behind the slowest request.
 */
export default function DashboardPage() {
  const { user, loading } = useAuth()
  const { isAdmin, isProjectManager, isResearcher, canCreateProject } = usePermissions()

  // AuthProvider redirects when unauthenticated; skeleton only while the session check runs.
  if (loading || !user) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <div className="flex flex-col gap-6 p-4 lg:p-6">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${user.name} · ${formatRoleLabel(user.role)}`}
        actions={canCreateProject ? <CreateProjectDialog /> : undefined}
      />

      <div className="flex flex-col gap-6 p-4 lg:p-6">
          <div>
            <h2 className="text-[1.625rem] font-extrabold leading-tight tracking-tight">
              Hello, {user.name}
            </h2>
            <WidgetErrorBoundary label="stats">
              <Suspense fallback={<StatsLineSkeleton />}>
                <StatsLine />
              </Suspense>
            </WidgetErrorBoundary>
          </div>

          {/* Main Content Grid */}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            {/* Projects Section */}
            <div className="min-w-0">
              <WidgetErrorBoundary label="your projects">
                <Suspense fallback={<ProjectsWidgetSkeleton />}>
                  <ProjectsWidget userRole={user.role} userName={user.name} canCreateProject={canCreateProject} />
                </Suspense>
              </WidgetErrorBoundary>
            </div>

            {/* Sidebar Widgets */}
            <div className="flex flex-col gap-6">
              {isResearcher && (
                <WidgetErrorBoundary label="recent activity">
                  <Suspense fallback={<RecentActivityWidgetSkeleton />}>
                    <RecentActivityWidget userRole={user.role} userName={user.name} />
                  </Suspense>
                </WidgetErrorBoundary>
              )}

              {isAdmin && (
                <WidgetErrorBoundary label="recent audit logs">
                  <Suspense fallback={<AuditLogsWidgetSkeleton />}>
                    <AuditLogsWidget />
                  </Suspense>
                </WidgetErrorBoundary>
              )}

              {(isAdmin || isProjectManager) && (
                <WidgetErrorBoundary label="users">
                  <Suspense fallback={<UsersWidgetSkeleton />}>
                    <UsersWidget />
                  </Suspense>
                </WidgetErrorBoundary>
              )}
            </div>
          </div>
      </div>
    </>
  )
}
