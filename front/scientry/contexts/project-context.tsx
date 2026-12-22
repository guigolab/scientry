"use client"

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react"
import useSWR, { type KeyedMutator } from "swr"
import { useParams, notFound } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import { usePermissions } from "@/hooks/use-permissions"
import {
  projectKey,
  projectFetcher,
  projectSchemaKey,
  projectSchemaFetcher,
} from "@/lib/swr-config"
import { notify } from "@/lib/notify"
import { ApiError } from "@/lib/api-client"
import type { ProjectSchema, ResearchModel } from "@/types"

export type ProjectDetails = {
  project_id: string
  name: string
  version: string
  description?: string
  archived: boolean
}

interface ProjectContextValue {
  projectId: string
  project: ProjectDetails | undefined
  schema: (ProjectSchema & { models: ResearchModel[] }) | undefined
  isArchived: boolean
  canEditProject: boolean
  canEditData: boolean
  loading: boolean
  error: Error | undefined
  mutateProject: KeyedMutator<ProjectDetails>
  mutateSchema: KeyedMutator<ProjectSchema & { models: ResearchModel[] }>
}

const ProjectContext = createContext<ProjectContextValue | undefined>(undefined)

interface ProjectProviderProps {
  children: ReactNode
  /**
   * Server-fetched initial data (see `app/projects/[projectId]/layout.tsx`), passed as SWR
   * `fallbackData` so the first render already has data instead of showing a spinner — SWR then
   * takes over client-side revalidation/mutation as usual.
   */
  initialProject?: ProjectDetails
  initialSchema?: ProjectSchema & { models: ResearchModel[] }
}

export function ProjectProvider({
  children,
  initialProject,
  initialSchema,
}: ProjectProviderProps) {
  const params = useParams()
  const projectId = params.projectId as string
  const { user } = useAuth()
  const permissions = usePermissions()

  const {
    data: schema,
    error: schemaError,
    isLoading: schemaLoading,
    mutate: mutateSchema,
  } = useSWR(
    user && projectId ? projectSchemaKey(projectId) : null,
    projectSchemaFetcher,
    { fallbackData: initialSchema }
  )

  const {
    data: project,
    error: projectError,
    isLoading: projectLoading,
    mutate: mutateProject,
  } = useSWR(user && projectId ? projectKey(projectId) : null, projectFetcher, {
    fallbackData: initialProject,
  })

  const error = (schemaError || projectError) as Error | undefined
  const loading = !user || schemaLoading || projectLoading
  const notFoundError =
    (schemaError instanceof ApiError && schemaError.status === 404) ||
    (projectError instanceof ApiError && projectError.status === 404)

  useEffect(() => {
    if (error && !notFoundError) {
      notify.error(error)
    }
  }, [error, notFoundError])

  if (notFoundError) {
    notFound()
  }

  const canEditProject = permissions.canEditProject(projectId)
  const canEditData = permissions.canEditData(projectId)

  const value = useMemo<ProjectContextValue>(
    () => ({
      projectId,
      project,
      schema,
      isArchived: Boolean(project?.archived),
      canEditProject,
      canEditData,
      loading,
      error,
      mutateProject,
      mutateSchema,
    }),
    [
      projectId,
      project,
      schema,
      canEditProject,
      canEditData,
      loading,
      error,
      mutateProject,
      mutateSchema,
    ]
  )

  if (!user || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  // Non-404 errors (network/5xx) bubble to the nearest `error.tsx` boundary instead of a
  // silent "not found" message — those are recoverable via retry, unlike a missing project.
  if (error) {
    throw error
  }

  if (!project || !schema) {
    notFound()
  }

  return (
    <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
  )
}

export function useProject() {
  const context = useContext(ProjectContext)
  if (context === undefined) {
    throw new Error("useProject must be used within a ProjectProvider")
  }
  return context
}
