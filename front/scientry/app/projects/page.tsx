"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { ProjectCard } from "@/components/project-card"
import { CreateProjectDialog } from "@/components/create-project-dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Search, ChevronLeft, ChevronRight } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import { usePermissions } from "@/hooks/use-permissions"
import { fetchProjects, lookupProject, type ProjectSchema } from "@/lib/api"
import { notify } from "@/lib/notify"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { EmptyState } from "@/components/empty-state"
import { CardGridSkeleton } from "@/components/skeletons/layout-skeletons"
import { useRegisterShortcuts } from "@/components/keyboard-shortcuts-provider"

const LIMIT = 10

export default function ProjectsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { canCreateProject } = usePermissions()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [projects, setProjects] = useState<ProjectSchema[]>([])
  const [projectCounts, setProjectCounts] = useState<Record<string, { models: number; records: number }>>({})
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [searchInput, setSearchInput] = useState("")
  const [searchFilter, setSearchFilter] = useState("")
  // The backend only supports active (default) or archived; there is no "all" mode.
  const [archivedFilter, setArchivedFilter] = useState(false)
  const requestIdRef = useRef(0)
  const [currentPage, setCurrentPage] = useState(1)

  useRegisterShortcuts({
    focusSearch: () => searchInputRef.current?.focus(),
    createNew: canCreateProject ? () => router.push("/projects/new") : undefined,
    labels: {
      focusSearch: "Focus project search",
      createNew: "Create project",
    },
  })

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchFilter(searchInput)
      setCurrentPage(1) // Reset to first page on search
    }, 300)

    return () => clearTimeout(timer)
  }, [searchInput])

  const loadProjects = useCallback(async () => {
    if (!user) return

    // Ignore responses from superseded requests (fast filter/page changes).
    const requestId = ++requestIdRef.current
    try {
      setLoading(true)
      const offset = (currentPage - 1) * LIMIT
      const archived = archivedFilter

      // Role-based fetching: admins see all projects, others see only their assigned projects
      // This mirrors the Vue app's logic: role !== 'admin' ? getUserProjects(name, query) : getProjects(query)
      const response = await fetchProjects(
        {
          offset,
          limit: LIMIT,
          filter: searchFilter || undefined,
          archived,
        },
        user.role,
        user.name
      )

      if (requestId !== requestIdRef.current) return
      setProjects(response.data)
      setTotal(response.total)

      // Per-page lookup for real model/record totals (bounded by LIMIT)
      const counts: Record<string, { models: number; records: number }> = {}
      let lookupFailed = false
      await Promise.all(
        response.data.map(async (project) => {
          try {
            const lookup = await lookupProject(project.project_id)
            counts[project.project_id] = {
              models: Object.keys(lookup).length,
              records: Object.values(lookup).reduce((sum, n) => sum + n, 0),
            }
          } catch {
            counts[project.project_id] = { models: 0, records: 0 }
            lookupFailed = true
          }
        })
      )
      if (requestId !== requestIdRef.current) return
      setProjectCounts(counts)
      if (lookupFailed) {
        notify.error(new Error("Some project record counts could not be loaded"))
      }
    } catch (error) {
      if (requestId === requestIdRef.current) notify.error(error)
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [user, currentPage, searchFilter, archivedFilter])

  useEffect(() => {
    loadProjects()
  }, [loadProjects])

  const handleArchivedChange = (value: string) => {
    setArchivedFilter(value === "archived")
    setCurrentPage(1) // Reset to first page on filter change
  }

  const totalPages = Math.ceil(total / LIMIT)

  if (!user) {
    return (
      <>
        <PageHeader title="Projects" />
        <div className="p-4 lg:p-6">
          <CardGridSkeleton count={6} />
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Projects"
        description="Manage your research projects"
        actions={canCreateProject ? <CreateProjectDialog /> : undefined}
      />

      <div className="flex flex-col gap-6 p-4 lg:p-6">
        {/* Filters and Search */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              ref={searchInputRef}
              placeholder="Search by name or description..."
              className="pl-9"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              aria-label="Search projects"
            />
          </div>
          <Tabs value={archivedFilter ? "archived" : "active"} onValueChange={handleArchivedChange}>
            <TabsList aria-label="Project status">
              <TabsTrigger value="active">Active</TabsTrigger>
              <TabsTrigger value="archived">Archived</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

            {/* Loading State */}
            {loading && <CardGridSkeleton count={6} />}

            {/* Projects Grid */}
            {!loading && projects.length === 0 && (
              searchFilter ? (
                <EmptyState
                  variant="no-results"
                  title="No projects match your search"
                  description={`Nothing found for "${searchFilter}" among ${archivedFilter ? "archived" : "active"} projects.`}
                  primaryAction={{
                    label: "Clear search",
                    onClick: () => {
                      setSearchInput("")
                      setSearchFilter("")
                    },
                  }}
                />
              ) : archivedFilter ? (
                <EmptyState
                  variant="no-data"
                  title="No archived projects"
                  description="Projects you archive appear here and stay read-only."
                />
              ) : canCreateProject ? (
                <EmptyState
                  variant="no-data"
                  title="No projects yet"
                  description="Create your first project to start organising models and records."
                  primaryAction={{
                    label: "Create project",
                    onClick: () => router.push("/projects/new"),
                  }}
                />
              ) : (
                <EmptyState
                  variant="no-permission"
                  title="No projects available"
                  description="Ask an administrator to assign you to a project or create one for you."
                />
              )
            )}

            {!loading && projects.length > 0 && (
              <>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {projects.map((project) => {
                    // Parse created date from API response
                    // MongoDB date format: { $date: "ISO string" } or plain ISO string
                    let createdAt: string | { $date: string } | undefined = undefined
                    if (project.created) {
                      if (typeof project.created === "object" && project.created !== null && "$date" in project.created) {
                        // MongoDB date format: { $date: "2025-10-31T09:24:53.033Z" }
                        createdAt = project.created as { $date: string }
                      } else if (typeof project.created === "string") {
                        // Plain ISO string
                        createdAt = project.created
                      }
                    }

                    return (
                        <ProjectCard
                          key={project.project_id}
                          project={{
                            id: project.project_id,
                            name: project.name,
                            description: project.description || "",
                            status: project.archived ? "archived" : "active",
                            lead: "", // Not available in ProjectSchema
                            members: [], // Not available in ProjectSchema
                            models: projectCounts[project.project_id]?.models ?? 0,
                            records: projectCounts[project.project_id]?.records ?? 0,
                            createdAt,
                            updatedAt: "",
                            tags: [`v${project.version}`],
                            createdBy: project.created_by,
                          }}
                        />
                    )
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-muted-foreground">
                      Showing {(currentPage - 1) * LIMIT + 1} to {Math.min(currentPage * LIMIT, total)} of {total} projects
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1 || loading}
                      >
                        <ChevronLeft className="size-4" />
                        Previous
                      </Button>
                      <div className="text-sm text-muted-foreground">
                        Page {currentPage} of {totalPages}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages || loading}
                      >
                        Next
                        <ChevronRight className="size-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
      </div>
    </>
  )
}
