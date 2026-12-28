"use client"

import { Fragment, useEffect, useState, useMemo } from "react"
import { useParams, usePathname, useRouter, notFound } from "next/navigation"
import useSWR from "swr"
import { PageHeader } from "@/components/page-header"
import { QuickActions } from "@/components/quick-actions"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Info, Database, FileText, Image, Edit, Trash2, ChevronRight, MoreHorizontal } from "lucide-react"
import { updateModel, deleteModel } from "@/lib/api"
import {
  modelStatsKey,
  modelStatsFetcher,
  projectLookupKey,
  projectLookupFetcher,
} from "@/lib/swr-config"
import { notify } from "@/lib/notify"
import { useProject } from "@/contexts/project-context"
import { ModelFormSidebar } from "@/components/model-form-sidebar"
import { ModelFormStoreProvider, useModelFormStore } from "@/stores/model-form-store"
import { ModelDeleteModal } from "@/components/modals/model-delete-modal"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { seg } from "@/lib/url"
import { tapeOf } from "@/lib/tape"
import { Tape } from "@/components/tape"

const ARCHIVED_REASON = "This project is archived and read-only"

interface ModelLayoutProps {
  children: React.ReactNode
}

function ModelLayoutContent({ children }: ModelLayoutProps) {
  const params = useParams()
  const pathname = usePathname()
  const router = useRouter()
  const modelName = params.modelName as string
  const {
    projectId,
    project,
    schema: projectSchema,
    isArchived,
    canEditProject,
    mutateSchema,
  } = useProject()

  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const { open: openModelForm, setExistingModels } = useModelFormStore()

  const decodedModelName = decodeURIComponent(modelName)

  // SWR (not local state) so protocols/images upload & delete flows can refresh these badges via
  // `mutate(modelStatsKey(...))` without needing a callback threaded down through the router.
  const { data: modelStats, isLoading: statsLoading } = useSWR(
    projectId ? modelStatsKey(projectId, decodedModelName) : null,
    modelStatsFetcher
  )
  const totalProtocols = modelStats?.protocols || 0
  const totalImages = modelStats?.images || 0

  // Shared with the model-detail page (`page.tsx`) via the same key, so navigating between a
  // model's tabs within one project reuses this cached response instead of re-fetching it.
  const { data: projectLookup, mutate: mutateLookup, isLoading: lookupLoading } = useSWR(projectId ? projectLookupKey(projectId) : null, projectLookupFetcher)
  // Edit mode (controlled vs override) depends on these counts, so don't open the form before they are known.
  const countsLoading = statsLoading || lookupLoading

  const currentModel = useMemo(() => {
    if (!projectSchema) return null
    return (
      projectSchema.models.find((m) => m.name === decodedModelName) ||
      projectSchema.models.find(
        (m) => m.name.toLowerCase() === decodedModelName.toLowerCase()
      ) ||
      null
    )
  }, [projectSchema, decodedModelName])

  const totalRecords = (currentModel && projectLookup?.[currentModel.name]) || 0

  useEffect(() => {
    if (projectSchema) {
      setExistingModels(projectSchema.models)
    }
  }, [projectSchema, setExistingModels])

  // Model genuinely absent from the schema (not just "still loading") -> the not-found.tsx
  // boundary for this segment, instead of an inline "not found" message.
  if (!currentModel && projectSchema) {
    notFound()
  }

  const fields = currentModel?.fields || []
  const pathParts = pathname?.split("/").filter(Boolean) || []
  const viewValue =
    pathParts[pathParts.length - 1] === modelName
      ? "details"
      : pathParts[pathParts.length - 1] || "details"

  const projectPath = `/projects/${seg(projectId)}`
  const modelPath = `${projectPath}/models/${encodeURIComponent(currentModel?.name || decodedModelName)}`
  const breadcrumbItems: Array<{ label: string; href?: string }> = [
    { label: "Projects", href: "/projects" },
    { label: project?.name || projectId, href: projectPath },
    { label: currentModel?.name || decodedModelName, href: modelPath },
  ]

  if (viewValue !== "details") {
    breadcrumbItems.push({
      label: viewValue.charAt(0).toUpperCase() + viewValue.slice(1),
    })
  }

  const navigationOptions = [
    { value: "details", label: "Details", icon: Info, count: undefined as number | undefined },
    { value: "records", label: "Records", icon: Database, count: totalRecords },
    { value: "protocols", label: "Protocols", icon: FileText, count: totalProtocols },
    { value: "images", label: "Images", icon: Image, count: totalImages },
  ]

  const modelNames = useMemo(() => projectSchema?.models.map((m) => m.name) ?? [], [projectSchema])
  const ancestors = useMemo(() => {
    const out: string[] = []
    const byName = new Map(projectSchema?.models.map((m) => [m.name, m]) ?? [])
    for (let p = currentModel?.reference_model; p && byName.has(p) && !out.includes(p); p = byName.get(p)?.reference_model)
      out.unshift(p)
    return out
  }, [projectSchema, currentModel])

  const dependentModels = useMemo(() => {
    if (!projectSchema || !currentModel) return []
    return projectSchema.models
      .filter((m) => m.reference_model === currentModel.name)
      .map((m) => m.name)
  }, [projectSchema, currentModel])

  const handleEdit = () => {
    if (!currentModel || !projectSchema || countsLoading) return
    // Dependent models (others referencing this one) must also force controlled mode,
    // not just this model's own records/protocols/images.
    const hasDataLinked =
      totalRecords > 0 || totalProtocols > 0 || totalImages > 0 || dependentModels.length > 0
    openModelForm({
      model: currentModel,
      existingModels: projectSchema.models,
      projectId,
      hasDataLinked,
      recordCount: totalRecords,
      onSave: async (updatedModel, override) => {
        try {
          const message = await updateModel(
            projectId,
            currentModel.name,
            updatedModel,
            override
          )
          notify.success(message || `Model "${updatedModel.name}" updated`)
          await mutateSchema()
          await mutateLookup()
          if (updatedModel.name !== currentModel.name) {
            router.replace(`${projectPath}/models/${encodeURIComponent(updatedModel.name)}`)
          }
        } catch (error) {
          notify.error(error)
          throw error
        }
      },
    })
  }

  const handleDelete = () => {
    setShowDeleteModal(true)
  }

  const handleDeleteConfirm = async () => {
    if (!currentModel) return
    const message = await deleteModel(projectId, currentModel.name)
    const depNote =
      dependentModels.length > 0
        ? ` (including ${dependentModels.length} dependent model${dependentModels.length !== 1 ? "s" : ""})`
        : ""
    notify.success(message || `Model "${currentModel.name}" deleted${depNote}`)
    await Promise.all([mutateSchema(), mutateLookup()])
    router.push(projectPath)
  }

  // `!currentModel` here (with notFound() above already handling the "genuinely absent" case)
  // just means projectSchema hasn't resolved yet. Counts load independently and fill in the tab badges.
  if (!currentModel) {
    return (
      <>
        <PageHeader breadcrumbs={breadcrumbItems} />
        <div className="flex flex-col gap-6 p-4 lg:p-6">
          <div className="space-y-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      </>
    )
  }

  const canEditModel = canEditProject
  const editLabel = isArchived ? ARCHIVED_REASON : undefined

  return (
    <>
      <PageHeader
        breadcrumbs={breadcrumbItems}
        actions={
          <>
            <QuickActions
              projectId={projectId}
              modelName={decodedModelName}
              isArchived={isArchived}
            />
            {canEditModel && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="Model actions">
                    <MoreHorizontal aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem disabled={isArchived || countsLoading} onSelect={handleEdit} title={editLabel}>
                    <Edit className="mr-2 size-4" />
                    Edit model
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={isArchived}
                    onSelect={handleDelete}
                    title={editLabel}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="mr-2 size-4" />
                    Delete model
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      />

      <div className="flex flex-col gap-6 p-4 lg:p-6">
        <div>
          <h1 className="sr-only">{currentModel.name}</h1>
          <div className="flex flex-wrap items-center gap-1.5">
            {ancestors.map((a) => (
              <Fragment key={a}>
                <Link href={`${projectPath}/models/${encodeURIComponent(a)}`} title={`Parent model ${a}`} className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Tape color={tapeOf(modelNames, a)} size="sm">{a}</Tape>
                </Link>
                <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
              </Fragment>
            ))}
            <Tape color={tapeOf(modelNames, currentModel.name)} size="lg" unroll={0} key={currentModel.name}>
              {currentModel.name}
            </Tape>
            {dependentModels.length > 0 && <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />}
            {dependentModels.map((c) => (
              <Link key={c} href={`${projectPath}/models/${encodeURIComponent(c)}`} title={`Child model ${c}`} className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Tape color={tapeOf(modelNames, c)} size="sm">{c}</Tape>
              </Link>
            ))}
            {isArchived && <Badge variant="secondary" className="ml-2">Archived</Badge>}
          </div>
          <p className="mt-2.5 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            {currentModel.description && <span>{currentModel.description} ·</span>}
            <span>{fields.length} attribute{fields.length !== 1 ? "s" : ""} · ID</span>
            <span className="font-mono text-xs text-foreground">
              {currentModel.inherit_reference_id && currentModel.reference_model ? `{${currentModel.reference_model}}_` : ""}
              {(currentModel.id_format ?? []).map((f) => `{${f}}`).join("_")}
            </span>
          </p>
        </div>

        <nav aria-label="Model sections" className="-mb-2 flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]">
          {navigationOptions.map((opt) => {
            const Icon = opt.icon
            const isActive =
              viewValue === opt.value || (opt.value === "details" && viewValue === modelName)
            const href = `${modelPath}${opt.value === "details" ? "" : `/${opt.value}`}`

            return (
              <Link
                key={opt.value}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-4" aria-hidden />
                {opt.label}
                {opt.count !== undefined && opt.count > 0 && (
                  <span className="font-mono text-[11px] font-normal text-muted-foreground">
                    {opt.count.toLocaleString()}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        {children}
      </div>
      <ModelFormSidebar />
      {currentModel && (
        <ModelDeleteModal
          open={showDeleteModal}
          onOpenChange={setShowDeleteModal}
          projectId={projectId}
          projectName={project?.name}
          modelName={currentModel.name}
          recordCount={totalRecords}
          protocolCount={totalProtocols}
          imageCount={totalImages}
          dependentModels={dependentModels}
          onConfirm={handleDeleteConfirm}
        />
      )}
    </>
  )
}

export default function ModelLayout({ children }: ModelLayoutProps) {
  return (
    <ModelFormStoreProvider>
      <ModelLayoutContent>{children}</ModelLayoutContent>
    </ModelFormStoreProvider>
  )
}
