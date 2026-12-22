"use client"

import Link from "next/link"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { Database, FolderOpen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/empty-state"
import { CardGridSkeleton } from "@/components/skeletons/layout-skeletons"
import {
  dashboardProjectsFetcher,
  dashboardProjectsKey,
  projectLookupFetcher,
  projectLookupKey,
} from "@/lib/swr-config"

/** Model count from the per-project lookup (the project list payload carries no model data). */
function ProjectModelCount({ projectId }: { projectId: string }) {
  const { data } = useSWR(projectLookupKey(projectId), projectLookupFetcher)
  if (!data) return <span className="inline-block h-3 w-14 animate-pulse rounded bg-muted" aria-hidden />
  const count = Object.keys(data).length
  return (
    <span>
      {count} {count === 1 ? "model" : "models"}
    </span>
  )
}

/**
 * "My Projects" grid — role-scoped first page of projects. Shares its SWR key with
 * `RecentActivityWidget` (researcher sidebar widget) so both reuse a single request. Streams in
 * its own `<Suspense>` boundary in `app/page.tsx`.
 */
export function ProjectsWidget({
  userRole,
  userName,
  canCreateProject,
}: {
  userRole: string
  userName: string
  canCreateProject: boolean
}) {
  const router = useRouter()
  const { data: projectsResponse } = useSWR(
    dashboardProjectsKey(userRole, userName),
    dashboardProjectsFetcher,
    { suspense: true }
  )
  const projects = projectsResponse.data

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FolderOpen className="size-6 text-primary" />
            <CardTitle>My Projects</CardTitle>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/projects">View all</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {projects.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {projects.map((project) => (
              <div
                key={project.project_id}
                className="group relative rounded-xl border border-border bg-muted/50 p-5 transition-colors hover:border-primary has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                      <FolderOpen className="size-6 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold transition-colors group-hover:text-primary">
                        <Link
                          href={`/projects/${encodeURIComponent(project.project_id)}`}
                          className="outline-none after:absolute after:inset-0"
                        >
                          {project.name}
                        </Link>
                      </h3>
                      <p className="text-sm text-muted-foreground">v{project.version}</p>
                    </div>
                  </div>
                  <Badge variant={project.archived ? "secondary" : "default"} className="text-xs">
                    {project.archived ? "Archived" : "Active"}
                  </Badge>
                </div>
                {project.description && (
                  <p className="mb-4 mt-3 min-h-[3.25rem] text-sm text-muted-foreground line-clamp-2">
                    {project.description}
                  </p>
                )}
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Database className="size-3" />
                    <ProjectModelCount projectId={project.project_id} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : canCreateProject ? (
          <EmptyState
            variant="no-data"
            title="No projects yet"
            description="Get started by creating your first project."
            primaryAction={{
              label: "Create project",
              onClick: () => router.push("/projects/new"),
            }}
            className="border-0 bg-transparent py-8"
          />
        ) : (
          <EmptyState
            variant="no-permission"
            title="No projects yet"
            description="Contact an administrator to get access to projects."
            className="border-0 bg-transparent py-8"
          />
        )}
      </CardContent>
    </Card>
  )
}

export function ProjectsWidgetSkeleton() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <FolderOpen className="size-6 text-primary" />
          <CardTitle>My Projects</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <CardGridSkeleton count={4} className="md:grid-cols-2" />
      </CardContent>
    </Card>
  )
}
