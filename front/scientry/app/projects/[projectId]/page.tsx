"use client"

import { useEffect, useState, useCallback, useMemo, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { CardGridSkeleton } from "@/components/skeletons/layout-skeletons"
import { LoadFailed } from "@/components/empty-state"
import { Archive, ArchiveRestore, Plus, Activity, Network, Pencil, Trash2, CornerLeftUp } from "lucide-react"
import { lookupProjectDetail, archiveProject, unarchiveProject, createModel, updateProject, deleteProject } from "@/lib/api"
import { notify } from "@/lib/notify"
import { seg } from "@/lib/url"
import { useProject } from "@/contexts/project-context"
import { Gated } from "@/components/gated"
import { ModelMap, type MapModel } from "@/components/charts/model-map"
import { Panel } from "@/components/panel"
import { Tape, tapeVar } from "@/components/tape"
import { tapeOf } from "@/lib/tape"
import { ModelFormSidebar } from "@/components/model-form-sidebar"
import { ModelFormStoreProvider, useModelFormStore } from "@/stores/model-form-store"
import { ArchiveProjectModal } from "@/components/modals/archive-project-modal"
import { EditProjectModal, DeleteProjectModal } from "@/components/modals/project-manage-modals"
import { usePermissions } from "@/hooks/use-permissions"
import { ProjectActivityFeed } from "@/components/project-activity-feed"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const ARCHIVED_REASON = "This project is archived and read-only"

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
  // undefined until the first answer: "0 records" would be wrong, above all in the question before a delete
  const [stats, setStats] = useState<Awaited<ReturnType<typeof lookupProjectDetail>>>()
  const [showArchiveModal, setShowArchiveModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const { isAdmin } = usePermissions()
  const [hovered, setHovered] = useState<string | null>(null)

  const { open: openModelForm, setExistingModels } = useModelFormStore()

  const loadProjectStats = useCallback(async () => {
    if (!projectId || !projectSchema) return

    try {
      setStatsLoading(true)
      setStats(await lookupProjectDetail(projectId))
      setExistingModels(projectSchema.models)
    } catch (error) {
      notify.error(error)
    } finally {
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

  const handleEditSave = async (description: string) => {
    notify.success(await updateProject(projectId, description))
    await Promise.all([mutateProject(), mutateSchema()])
  }

  const handleDeleteConfirm = async () => {
    notify.success(await deleteProject(projectId))
    router.push("/projects")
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

  const mapModels = useMemo<MapModel[]>(() => {
    const models = projectSchema?.models ?? []
    const names = models.map((m) => m.name)
    return models.map((m) => ({
      name: m.name,
      parent: m.reference_model,
      records: stats?.[m.name]?.records ?? 0,
      attributes: m.fields.length,
      description: m.description,
      idFormat:
        (m.inherit_reference_id && m.reference_model ? `{${m.reference_model}}_` : "") +
        (m.id_format ?? []).map((f) => `{${f}}`).join("_"),
      color: tapeOf(names, m.name),
      href: `/projects/${seg(projectId)}/models/${encodeURIComponent(m.name)}`,
    }))
  }, [stats, projectSchema, projectId])
  const total = (kind: "records" | "protocols" | "images") =>
    Object.values(stats ?? {}).reduce((sum, model) => sum + model[kind], 0)

  // Consume the `?action=new-model` deep link from QuickActions on other pages.
  useEffect(() => {
    if (searchParams.get("action") === "new-model" && projectSchema) {
      if (canEditProject && !isArchived) handleNewModelClick()
      else notify.info(isArchived ? ARCHIVED_REASON : "You don't have permission to create models")
      router.replace(`/projects/${seg(projectId)}`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, projectSchema])

  // Only the first load blocks the page; later refreshes (after model create, etc.) update in place.
  if (!stats) {
    return (
      <>
        <PageHeader breadcrumbs={[{ label: "Projects", href: "/projects" }, { label: projectSchema?.name || projectId }]} />
        {statsLoading ? (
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
        ) : (
          <LoadFailed what="this project" onRetry={loadProjectStats} className="m-4 lg:m-6" />
        )}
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
            <Gated allowed={canEditProject} disabledReason={isArchived ? ARCHIVED_REASON : null}>
              <Button variant="outline" size="sm" onClick={() => setShowEditModal(true)}>
                <Pencil className="mr-2 size-4" />
                Edit
              </Button>
            </Gated>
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
            {isArchived && isAdmin && (
              <Button variant="outline" size="sm" className="text-destructive" onClick={() => setShowDeleteModal(true)}>
                <Trash2 className="mr-2 size-4" />
                Delete
              </Button>
            )}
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
            <div>
              <h1 className="truncate text-[1.625rem] font-extrabold leading-tight tracking-tight">{projectSchema.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <Badge variant="outline" className="font-mono">{/^v/i.test(projectSchema.version) ? "" : "v"}{projectSchema.version}</Badge>
                <Badge variant={isArchived ? "secondary" : "outline"} className={isArchived ? undefined : "border-transparent bg-success/12 text-success"}>
                  {isArchived ? "Archived" : "Active"}
                </Badge>
                <span>
                  {mapModels.length} model{mapModels.length === 1 ? "" : "s"} ·{" "}
                  <span className="font-mono text-xs text-foreground">{total("records").toLocaleString()}</span> records ·{" "}
                  {total("protocols")} protocols · {total("images").toLocaleString()} images
                </span>
              </div>
              {projectSchema.description && (
                <p className="mt-2 max-w-[70ch] text-sm text-muted-foreground">{projectSchema.description}</p>
              )}
            </div>

            <Tabs defaultValue="overview">
              <TabsList>
                <TabsTrigger value="overview">
                  <Network className="mr-1.5 size-4" />
                  Overview
                </TabsTrigger>
                <TabsTrigger value="activity">
                  <Activity className="mr-1.5 size-4" />
                  Activity
                </TabsTrigger>
              </TabsList>

              <TabsContent value="overview">
                {mapModels.length > 0 ? (
                  <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
                    <Panel title="Model map" hint="Hover to trace a lineage · click to pin · double-click to open">
                      <ModelMap models={mapModels} focus={hovered} onFocusChange={setHovered} />
                    </Panel>
                    <Panel title="Models" hint="records · attributes · files">
                      <ul>
                        {mapModels.map((m, i) => {
                          const files = (stats[m.name]?.protocols ?? 0) + (stats[m.name]?.images ?? 0)
                          return (
                            <li key={m.name} className="border-b border-border last:border-0">
                              <Link
                                href={m.href}
                                onMouseEnter={() => setHovered(m.name)}
                                onMouseLeave={() => setHovered(null)}
                                onFocus={() => setHovered(m.name)}
                                onBlur={() => setHovered(null)}
                                style={tapeVar(m.color)}
                                className="flex items-center gap-4 px-4 py-3 outline-none transition-colors hover:bg-[color-mix(in_oklab,var(--c)_10%,var(--card))] focus-visible:bg-[color-mix(in_oklab,var(--c)_10%,var(--card))]"
                              >
                                <span className="flex min-w-0 flex-col items-start gap-1">
                                  <Tape color={m.color} unroll={i}>{m.name}</Tape>
                                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                    {m.parent ? (
                                      <>
                                        <CornerLeftUp className="size-3" aria-hidden />
                                        from {m.parent}
                                      </>
                                    ) : (
                                      "Root model"
                                    )}
                                  </span>
                                </span>
                                <span className="ml-auto flex shrink-0 gap-4 text-xs whitespace-nowrap text-muted-foreground">
                                  <span><b className="font-mono font-semibold text-foreground">{m.records.toLocaleString()}</b> rec</span>
                                  <span className="hidden sm:inline"><b className="font-mono font-semibold text-foreground">{m.attributes}</b> attr</span>
                                  <span className="hidden sm:inline"><b className="font-mono font-semibold text-foreground">{files.toLocaleString()}</b> files</span>
                                </span>
                              </Link>
                            </li>
                          )
                        })}
                      </ul>
                    </Panel>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-input py-14 text-center">
                    <Network className="size-8 text-muted-foreground" aria-hidden />
                    <h3 className="font-semibold">No models yet</h3>
                    <p className="max-w-[48ch] text-sm text-muted-foreground">
                      {canEditProject
                        ? "A model is like a spreadsheet: you define its columns, then records are its rows."
                        : "No models available in this project"}
                    </p>
                    <Gated allowed={canEditProject} disabledReason={isArchived ? ARCHIVED_REASON : null}>
                      <Button variant="default" onClick={handleNewModelClick}>
                        <Plus className="mr-2 size-4" />
                        Create Model
                      </Button>
                    </Gated>
                  </div>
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
      <EditProjectModal
        open={showEditModal}
        onOpenChange={setShowEditModal}
        projectName={projectSchema.name}
        description={projectSchema.description ?? ""}
        onSave={handleEditSave}
      />
      <DeleteProjectModal
        open={showDeleteModal}
        onOpenChange={setShowDeleteModal}
        projectId={projectId}
        modelCount={mapModels.length}
        recordCount={total("records")}
        onConfirm={handleDeleteConfirm}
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
