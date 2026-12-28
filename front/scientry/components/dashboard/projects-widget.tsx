"use client"

import Link from "next/link"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/empty-state"
import { Panel } from "@/components/panel"
import { tapeVar } from "@/components/tape"
import { TAPES } from "@/lib/tape"
import {
  dashboardProjectsFetcher,
  dashboardProjectsKey,
  projectLookupFetcher,
  projectLookupKey,
} from "@/lib/swr-config"

/**
 * Records per model as one bar of tape colours (the project list payload carries no model data, so
 * this reads the per-project lookup; its keys come back in model creation order, like the schema).
 */
function ModelStack({ projectId }: { projectId: string }) {
  const { data } = useSWR(projectLookupKey(projectId), projectLookupFetcher)
  if (!data) return <span className="block h-3.5 w-full animate-pulse rounded bg-muted" aria-hidden />
  const entries = Object.entries(data)
  const total = entries.reduce((sum, [, n]) => sum + n, 0)
  if (!entries.length) return <span className="text-xs text-muted-foreground">No models yet</span>
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="img"
        aria-label={`${entries.length} models, ${total.toLocaleString()} records`}
        className="flex h-3.5 w-full gap-0.5 overflow-hidden rounded-[3px]"
      >
        {entries.map(([name, n], i) => (
          <i
            key={name}
            title={`${name}: ${n.toLocaleString()}`}
            className="stack-grow min-w-1 bg-[var(--c)]"
            style={{ ...tapeVar(TAPES[i % TAPES.length]), flex: Math.max(total ? n / total : 1, 0.02), ["--i" as string]: i }}
          />
        ))}
      </div>
      <span className="text-xs text-muted-foreground">
        {entries.length} model{entries.length === 1 ? "" : "s"} ·{" "}
        <span className="font-mono text-foreground">{total.toLocaleString()}</span> records
      </span>
    </div>
  )
}

/**
 * "Your projects" — role-scoped first page of projects. Shares its SWR key with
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
    <Panel
      title="Your projects"
      hint="bars show records per model"
      actions={
        <Button asChild variant="ghost" size="sm">
          <Link href="/projects">View all</Link>
        </Button>
      }
    >
      {projects.length > 0 ? (
        <ul>
          {projects.map((project) => (
            <li key={project.project_id} className="border-b border-border last:border-0">
              <Link
                href={`/projects/${encodeURIComponent(project.project_id)}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 px-4 py-3.5 outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_auto]"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="truncate">{project.name}</span>
                    <Badge variant="outline" className="font-mono">{/^v/i.test(project.version) ? "" : "v"}{project.version}</Badge>
                    {project.archived && <Badge variant="secondary">Archived</Badge>}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {project.description || "No description"}
                  </span>
                </span>
                <span className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
                  <ModelStack projectId={project.project_id} />
                </span>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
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
    </Panel>
  )
}

export function ProjectsWidgetSkeleton() {
  return (
    <Panel title="Your projects">
      <div className="flex flex-col gap-3 p-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-md bg-muted" />
        ))}
      </div>
    </Panel>
  )
}
