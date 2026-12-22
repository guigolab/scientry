"use client"

import { useEffect, useState, useCallback, useRef, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import dynamic from "next/dynamic"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { CardGridSkeleton } from "@/components/skeletons/layout-skeletons"
import { Database, FileText, Image as ImageIcon, Archive, ArchiveRestore, Plus, Activity, Network, GitBranch } from "lucide-react"
import { lookupProject, getModelStats, archiveProject, unarchiveProject, createModel } from "@/lib/api"
import { notify } from "@/lib/notify"
import { seg } from "@/lib/url"
import { useProject } from "@/contexts/project-context"
import { Gated } from "@/components/gated"
import { ModelCard } from "@/components/model-card"
import { ModelFormSidebar } from "@/components/model-form-sidebar"
import { ModelFormStoreProvider, useModelFormStore } from "@/stores/model-form-store"
import { ArchiveProjectModal } from "@/components/modals/archive-project-modal"
import { ProjectActivityFeed } from "@/components/project-activity-feed"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

// `ModelRelationshipGraph` drives D3 directly against the DOM (ResizeObserver, window resize
// listeners) so it cannot render server-side. `ModelTreeView` is plain SVG/JSX (D3 only for
// layout math) so it's safe to keep SSR-able — both are still split into their own chunk since
// neither is needed until a project with models renders the relationship section.
const ModelRelationshipGraph = dynamic(
  () => import("@/components/charts/model-relationship-graph").then((m) => m.ModelRelationshipGraph),
  { ssr: false, loading: () => <Skeleton className="h-full w-full rounded-lg" /> }
)
const ModelTreeView = dynamic(
  () => import("@/components/charts/model-tree-view").then((m) => m.ModelTreeView),
  { loading: () => <Skeleton className="h-full w-full rounded-lg" /> }
)

const ARCHIVED_REASON = "This project is archived and read-only"

interface MappedModel {
  name: string
  refModel: string | undefined
  counts: number
  protocols: number
  images: number
}

interface StatCardProps {
  icon: React.ReactNode
  value: number
  label: string
  color: "primary" | "success" | "warning" | "info"
}

function StatCard({ icon, value, label, color }: StatCardProps) {
  const colorClasses = {
    primary: "bg-primary/10 text-primary border-primary/30",
    success: "bg-green-500/10 text-green-600 border-green-500/30",
    warning: "bg-yellow-500/10 text-yellow-600 border-yellow-500/30",
    info: "bg-blue-500/10 text-blue-600 border-blue-500/30",
  }

  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-6">
        <div className={`flex h-12 w-12 items-center justify-center rounded-lg border ${colorClasses[color]}`}>
          {icon}
        </div>
        <div>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-sm text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function ProjectDetailsPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const {
    projectId,
    schema: projectSchema,
    isArchived,
    canEditProject,
    mutateProject,
    mutateSchema,
  } = useProject()

  const [statsLoading, setStatsLoading] = useState(true)
  const hasLoadedStatsRef = useRef(false)
  const [mappedModels, setMappedModels] = useState<MappedModel[]>([])
  const [totalRecords, setTotalRecords] = useState(0)
  const [totalProtocols, setTotalProtocols] = useState(0)
  const [totalImages, setTotalImages] = useState(0)
  const [showArchiveModal, setShowArchiveModal] = useState(false)
  const [relationshipView, setRelationshipView] = useState<"graph" | "tree">("graph")

  const { open: openModelForm, setExistingModels } = useModelFormStore()

  const loadProjectStats = useCallback(async () => {
    if (!projectId || !projectSchema) return

    try {
      // Only block the page on the first load; later refreshes (after model create, etc.) update in place.
      if (!hasLoadedStatsRef.current) setStatsLoading(true)

      const stats = await lookupProject(projectId)
      const statsEntries = Object.entries(stats)

      const mapped: MappedModel[] = projectSchema.models.map((model) => {
        const counts = statsEntries.find(([k]) => k === model.name)?.[1] ?? 0
        return {
          name: model.name,
          refModel: model.reference_model,
          counts: counts as number,
          protocols: 0,
          images: 0,
        }
      })
      setMappedModels(mapped)
      setTotalRecords(mapped.reduce((sum, m) => sum + m.counts, 0))

      const modelStatsPromises = mapped.map(async (model) => {
        try {
          const modelStats = await getModelStats(projectId, model.name)
          return { name: model.name, protocols: modelStats.protocols || 0, images: modelStats.images || 0 }
        } catch {
          return { name: model.name, protocols: 0, images: 0 }
        }
      })

      const modelStatsResults = await Promise.all(modelStatsPromises)
      const updatedMapped = mapped.map((model) => {
        const modelStats = modelStatsResults.find((s) => s.name === model.name)
        return { ...model, protocols: modelStats?.protocols || 0, images: modelStats?.images || 0 }
      })
      setMappedModels(updatedMapped)
      setTotalProtocols(updatedMapped.reduce((sum, m) => sum + m.protocols, 0))
      setTotalImages(updatedMapped.reduce((sum, m) => sum + m.images, 0))

      setTimeout(() => {
        setExistingModels(projectSchema.models)
      }, 0)
    } catch (error) {
      notify.error(error)
    } finally {
      hasLoadedStatsRef.current = true
      setStatsLoading(false)
    }
  }, [projectId, projectSchema, setExistingModels])

  useEffect(() => {
    loadProjectStats()
  }, [loadProjectStats])

  const handleArchiveClick = () => {
    setShowArchiveModal(true)
  }

  const handleArchiveConfirm = async () => {
    const result = isArchived
      ? await unarchiveProject(projectId)
      : await archiveProject(projectId)
    notify.success(result.message || (isArchived ? "Project unarchived" : "Project archived"))
    await Promise.all([mutateProject(), mutateSchema()])
  }

  const handleNewModelClick = () => {
    if (!projectSchema) return
    openModelForm({
      existingModels: projectSchema.models,
      projectId,
      onSave: async (model) => {
        try {
          await createModel(projectId, model)
          notify.success(`Model "${model.name}" created`)
          await mutateSchema()
          await loadProjectStats()
        } catch (error) {
          notify.error(error)
          throw error
        }
      },
    })
  }

  const navigateToModel = (modelName: string) => {
    router.push(`/projects/${seg(projectId)}/models/${encodeURIComponent(modelName)}`)
  }

  // Consume the `?action=new-model` deep link from QuickActions on other pages.
  useEffect(() => {
    if (searchParams.get("action") === "new-model" && projectSchema) {
      if (canEditProject && !isArchived) handleNewModelClick()
      else notify.info(isArchived ? ARCHIVED_REASON : "You don't have permission to create models")
      router.replace(`/projects/${seg(projectId)}`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, projectSchema])

  if (statsLoading) {
    return (
      <>
        <PageHeader breadcrumbs={[{ label: "Projects", href: "/projects" }, { label: projectSchema?.name || projectId }]} />
        <div className="flex flex-col gap-6 p-4 lg:p-6">
          <div className="space-y-2 border-b border-border pb-6">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
          <CardGridSkeleton count={3} />
        </div>
      </>
    )
  }

  if (!projectSchema) {
    return (
      <>
        <PageHeader breadcrumbs={[{ label: "Projects", href: "/projects" }, { label: projectId }]} />
        <div className="flex min-h-[60vh] items-center justify-center">
          <p className="text-muted-foreground">Project not found</p>
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Projects", href: "/projects" },
          { label: projectSchema.name || projectId },
        ]}
        actions={
          <>
            <Gated allowed={canEditProject}>
              <Button variant="outline" size="sm" onClick={handleArchiveClick}>
                {isArchived ? (
                  <>
                    <ArchiveRestore className="mr-2 size-4" />
                    Unarchive
                  </>
                ) : (
                  <>
                    <Archive className="mr-2 size-4" />
                    Archive
                  </>
                )}
              </Button>
            </Gated>
            <Gated
              allowed={canEditProject}
              disabledReason={isArchived ? ARCHIVED_REASON : null}
            >
              <Button variant="default" size="sm" onClick={handleNewModelClick}>
                <Plus className="mr-2 size-4" />
                New Model
              </Button>
            </Gated>
          </>
        }
      />

          <div className="flex flex-col gap-6 p-4 lg:p-6">
            <div className="pb-6 border-b border-border">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h1 className="text-3xl font-bold truncate">{projectSchema.name}</h1>
                    <Badge variant={isArchived ? "secondary" : "default"}>
                      {isArchived ? "Archived" : "Active"}
                    </Badge>
                    <span className="text-sm font-medium text-muted-foreground flex-shrink-0">
                      v{projectSchema.version}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1.5 line-clamp-2">
                    {projectSchema.description || "Project overview and model management"}
                  </p>
                </div>
              </div>
            </div>

            <Tabs defaultValue="overview">
              <TabsList>
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="activity">
                  <Activity className="mr-1.5 size-4" />
                  Activity
                </TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="flex flex-col gap-6">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard icon={<Database className="size-5" />} value={mappedModels.length} label="Models" color="primary" />
                  <StatCard icon={<FileText className="size-5" />} value={totalRecords} label="Total Records" color="success" />
                  <StatCard icon={<FileText className="size-5" />} value={totalProtocols} label="Protocols" color="warning" />
                  <StatCard icon={<ImageIcon className="size-5" />} value={totalImages} label="Images" color="info" />
                </div>

                <div>
                  <h2 className="mb-4 text-xl font-semibold">Models</h2>
                  {mappedModels.length > 0 ? (
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {mappedModels.map((model) => (
                        <ModelCard
                          key={model.name}
                          model={model}
                          href={`/projects/${seg(projectId)}/models/${encodeURIComponent(model.name)}`}
                        />
                      ))}
                    </div>
                  ) : (
                    <Card>
                      <CardContent className="flex flex-col items-center justify-center gap-4 py-12 text-center">
                        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-muted">
                          <Database className="size-10 text-muted-foreground" />
                        </div>
                        <h3 className="text-lg font-semibold">No models yet</h3>
                        <p className="text-muted-foreground">
                          {canEditProject
                            ? "Get started by creating your first model"
                            : "No models available in this project"}
                        </p>
                        <Gated
                          allowed={canEditProject}
                          disabledReason={isArchived ? ARCHIVED_REASON : null}
                        >
                          <Button variant="default" onClick={handleNewModelClick}>
                            <Plus className="mr-2 size-4" />
                            Create Model
                          </Button>
                        </Gated>
                      </CardContent>
                    </Card>
                  )}
                </div>
                {mappedModels.length > 0 && (
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <Database className="size-6 text-primary" />
                          <CardTitle>Model Relationships</CardTitle>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant={relationshipView === "graph" ? "secondary" : "ghost"}
                            size="sm"
                            onClick={() => setRelationshipView("graph")}
                          >
                            <Network className="size-4 mr-2" />
                            Graph
                          </Button>
                          <Button
                            variant={relationshipView === "tree" ? "secondary" : "ghost"}
                            size="sm"
                            onClick={() => setRelationshipView("tree")}
                          >
                            <GitBranch className="size-4 mr-2" />
                            Tree
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="w-full h-[500px] min-h-[500px]">
                        {relationshipView === "graph" ? (
                          <ModelRelationshipGraph models={mappedModels} onNodeClick={navigateToModel} />
                        ) : (
                          <ModelTreeView models={mappedModels} onNodeClick={navigateToModel} />
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}

              </TabsContent>

              <TabsContent value="activity">
                <ProjectActivityFeed projectId={projectId} />
              </TabsContent>
            </Tabs>
      </div>
      <ModelFormSidebar />
      <ArchiveProjectModal
        open={showArchiveModal}
        onOpenChange={setShowArchiveModal}
        projectId={projectId}
        projectName={projectSchema?.name}
        archived={isArchived}
        onConfirm={handleArchiveConfirm}
      />
    </>
  )
}

export default function ProjectDetailsPage() {
  return (
    <ModelFormStoreProvider>
      <Suspense
        fallback={
          <div className="flex flex-col gap-6 p-4 lg:p-6">
            <Skeleton className="h-8 w-64" />
            <CardGridSkeleton count={3} />
          </div>
        }
      >
        <ProjectDetailsPageContent />
      </Suspense>
    </ModelFormStoreProvider>
  )
}
