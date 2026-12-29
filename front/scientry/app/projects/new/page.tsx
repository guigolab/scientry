"use client"

import { useState, useEffect, useCallback, useRef, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { DebounceInput } from "@/components/debounce-input"
import { Loader2, Info, Box, CheckCircle2, XCircle, Plus, Pencil, Trash2, Folder, Copy } from "lucide-react"
import {
  validateProject,
  createProject,
  getProjectSchema,
  type ProjectSchema,
  type ResearchModel,
} from "@/lib/api"
import { notify } from "@/lib/notify"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { ModelFormSidebar } from "@/components/model-form-sidebar"
import { EmptyState } from "@/components/empty-state"
import { useAuth } from "@/contexts/auth-context"
import { usePermissions } from "@/hooks/use-permissions"
import { ModelFormStoreProvider, useModelFormStore } from "@/stores/model-form-store"

const NAME_RULES = [(v: string) => v.length >= 3 || "Name must be at least 3 characters"]
const VERSION_RULES = [(v: string) => v.length > 0 || "Version is required"]

function NewProjectPageContent() {
  const router = useRouter()
  const { checkAuth } = useAuth()
  const searchParams = useSearchParams()
  const templateId = searchParams.get("template")

  const [projectForm, setProjectForm] = useState<Omit<ProjectSchema, "project_id"> & { project_id?: string }>({
    name: "",
    version: "",
    description: "",
    models: [],
    project_id: "",
  })
  const [projectIdExists, setProjectIdExists] = useState(false)
  const [isValidating, setIsValidating] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [editingModelIndex, setEditingModelIndex] = useState<number | null>(null)
  const [deleteModelIndex, setDeleteModelIndex] = useState<number | null>(null)
  const [templateSourceId, setTemplateSourceId] = useState<string | null>(null)
  const [templateLoading, setTemplateLoading] = useState(Boolean(templateId))
  const { open: openModelForm } = useModelFormStore()

  const projectFormRef = useRef(projectForm)
  const editingModelIndexRef = useRef(editingModelIndex)

  useEffect(() => {
    projectFormRef.current = projectForm
  }, [projectForm])

  useEffect(() => {
    editingModelIndexRef.current = editingModelIndex
  }, [editingModelIndex])

  useEffect(() => {
    if (!templateId) {
      setTemplateLoading(false)
      return
    }

    let cancelled = false

    const loadTemplate = async () => {
      setTemplateLoading(true)
      try {
        const schema = await getProjectSchema(templateId)
        if (cancelled) return
        const clonedModels = structuredClone(schema.models ?? [])
        setProjectForm((prev) => ({
          ...prev,
          name: "",
          version: "",
          project_id: "",
          description: schema.description || prev.description,
          models: clonedModels,
        }))
        setTemplateSourceId(templateId)
      } catch (error) {
        if (!cancelled) {
          notify.error(error)
          setTemplateSourceId(null)
        }
      } finally {
        if (!cancelled) setTemplateLoading(false)
      }
    }

    void loadTemplate()
    return () => {
      cancelled = true
    }
  }, [templateId])

  const mergedId = `${projectForm.name}_${projectForm.version}`

  const trimmedValue = (v: string) => v.trim().replace(/\s+/g, "")

  const handleNameChange = async (value: string) => {
    const trimmed = trimmedValue(value)
    setProjectForm((prev) => ({ ...prev, name: trimmed }))
  }

  const handleVersionChange = async (value: string) => {
    const trimmed = trimmedValue(value)
    setProjectForm((prev) => ({ ...prev, version: trimmed }))
  }

  useEffect(() => {
    if (projectForm.name.length < 3 || !projectForm.version) {
      setProjectIdExists(false)
      setIsValidating(false)
      return
    }

    // Ignore a slower response for an earlier name/version once the inputs have changed.
    let cancelled = false
    const currentMergedId = `${projectForm.name}_${projectForm.version}`
    setIsValidating(true)
    validateProject(currentMergedId)
      .then((exists) => {
        if (cancelled) return
        setProjectIdExists(exists)
        setProjectForm((prev) => ({ ...prev, project_id: exists ? "" : currentMergedId }))
      })
      .catch((error) => {
        if (!cancelled) console.error("Validation error:", error)
      })
      .finally(() => {
        if (!cancelled) setIsValidating(false)
      })
    return () => {
      cancelled = true
    }
  }, [projectForm.name, projectForm.version])

  const isModelValid = (model: ResearchModel): boolean => {
    const hasUnnamedAttributes = model.fields.some((f) => !f.key || f.key.trim() === "")
    const hasSelectWithoutOptions = model.fields.some(
      (f) => f.type === "select" && (!f.choices || f.choices.length === 0)
    )

    return (
      model.name?.length >= 3 &&
      model.fields.length > 0 &&
      !hasUnnamedAttributes &&
      !hasSelectWithoutOptions &&
      model.id_format.length > 0
    )
  }

  const handleSaveModel = useCallback((model: ResearchModel, _override: boolean) => {
    const currentIndex = editingModelIndexRef.current
    const currentModels = projectFormRef.current.models || []

    if (currentIndex !== null && currentIndex >= 0) {
      const oldName = currentModels[currentIndex]?.name
      // children of a renamed model follow its new name (otherwise submit fails: unknown parent)
      const updatedModels = currentModels.map((m) =>
        oldName && oldName !== model.name && m.reference_model === oldName ? { ...m, reference_model: model.name } : m
      )
      updatedModels[currentIndex] = model
      setProjectForm((prev) => ({ ...prev, models: updatedModels }))
      setEditingModelIndex(null)
    } else {
      setProjectForm((prev) => ({ ...prev, models: [...currentModels, model] }))
      setEditingModelIndex(null)
    }
  }, [])

  const handleAddModel = useCallback(() => {
    setEditingModelIndex(null)
    const currentModels = projectFormRef.current.models || []
    openModelForm({
      existingModels: currentModels,
      projectId: "new",
      onSave: handleSaveModel,
    })
  }, [openModelForm, handleSaveModel])

  const handleEditModel = useCallback((index: number) => {
    setEditingModelIndex(index)
    const currentModels = projectFormRef.current.models || []
    const modelToEdit = currentModels[index]
    openModelForm({
      model: modelToEdit,
      existingModels: currentModels,
      projectId: "new",
      onSave: handleSaveModel,
    })
  }, [openModelForm, handleSaveModel])

  const handleDeleteModel = (index: number) => {
    const removed = projectForm.models?.[index]?.name
    // children of a deleted model become top-level models, as the old client did
    const updatedModels = (projectForm.models || [])
      .filter((_, i) => i !== index)
      .map((m) => (m.reference_model === removed ? { ...m, reference_model: undefined } : m))
    setProjectForm((prev) => ({ ...prev, models: updatedModels }))
    setDeleteModelIndex(null)
  }

  const handleSubmit = async () => {
    if (!projectForm.name || projectForm.name.length < 3) {
      notify.error(new Error("Project name must be at least 3 characters"))
      return
    }
    if (!projectForm.version) {
      notify.error(new Error("Project version is required"))
      return
    }
    if (projectIdExists || !projectForm.project_id) {
      notify.error(new Error("Please ensure the project name/version combination is unique"))
      return
    }

    if (!projectForm.models || projectForm.models.length === 0) {
      notify.error(new Error("Please add at least one model"))
      return
    }

    const invalidModels = projectForm.models.filter((m) => !isModelValid(m))
    if (invalidModels.length > 0) {
      notify.error(new Error("Please fix invalid models before submitting"))
      return
    }

    setIsSubmitting(true)
    try {
      const projectData: ProjectSchema = {
        project_id: mergedId,
        name: projectForm.name || "",
        version: projectForm.version || "",
        description: projectForm.description,
        models: projectForm.models,
      }

      await createProject(projectData)
      notify.success("Project created")
      // The creator is added to the project's members: refresh identity so New Model / Archive show up.
      await checkAuth()
      router.push("/projects")
    } catch (error) {
      notify.error(error)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (templateLoading) {
    return (
      <>
        <PageHeader title="Create Project" />
        <div role="status" className="flex min-h-[60vh] items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          Loading template…
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Create Project"
        description="Define your project information and configure your data models"
      />

      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 lg:p-6">
            {templateSourceId && (
              <Alert>
                <Copy className="size-4" />
                <AlertTitle>Cloned from template</AlertTitle>
                <AlertDescription>
                  Cloned {projectForm.models?.length ?? 0}{" "}
                  {(projectForm.models?.length ?? 0) === 1 ? "model" : "models"} from{" "}
                  <span className="font-medium">{templateSourceId}</span>. Give this project a new
                  name and version.
                </AlertDescription>
              </Alert>
            )}

            <Card>
              <CardHeader>
                <div className="flex items-center gap-4 pb-4 border-b">
                  <Info className="size-5 text-muted-foreground" />
                  <div>
                    <CardTitle>Project Information</CardTitle>
                    <CardDescription>Enter the name and version of your project. The combination must be unique. Spaces are removed.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6 mt-6">
                <DebounceInput
                  value={projectForm.name || ""}
                  onChange={handleNameChange}
                  label="Project Name"
                  placeholder="Enter project name (min. 3 characters)"
                  rules={NAME_RULES}
                  loading={isValidating}
                  icon={<Folder className="size-4" />}
                />

                <DebounceInput
                  value={projectForm.version || ""}
                  onChange={handleVersionChange}
                  label="Project Version"
                  placeholder="e.g., 1.0.0 or 1.2"
                  rules={VERSION_RULES}
                  loading={isValidating}
                  icon={<Info className="size-4" />}
                />

                <div className="space-y-2">
                  <Label htmlFor="description" className="flex items-center gap-2">
                    <Info className="size-4" />
                    Project Description
                  </Label>
                  <Textarea
                    id="description"
                    placeholder="Describe your project (optional)"
                    value={projectForm.description}
                    onChange={(e) => setProjectForm((prev) => ({ ...prev, description: e.target.value }))}
                    rows={3}
                    className="w-full"
                  />
                </div>

                <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
                  {isValidating
                    ? "Checking that this name and version is available…"
                    : !projectIdExists && projectForm.project_id
                      ? `Project ID: ${projectForm.project_id}`
                      : ""}
                </p>

                {projectIdExists && (
                  <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-6">
                    <div className="flex items-start gap-4">
                      <XCircle className="size-5 text-destructive shrink-0 mt-0.5" />
                      <div>
                        <h6 className="text-destructive font-bold mb-2">Project &apos;{mergedId}&apos; already exists!</h6>
                        <p className="text-sm text-muted-foreground">
                          A project with this name and version combination already exists. Please choose a different name or version.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-4 pb-4 border-b">
                  <Box className="size-5 text-emerald-600" />
                  <div>
                    <CardTitle>Models</CardTitle>
                    <CardDescription>Define your data models. Each model represents a TSV file structure and can reference other models.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="mt-6">
                {(!projectForm.models || projectForm.models.length === 0) && (
                  <div className="flex flex-col items-center justify-center py-12 px-8 text-center">
                    <div className="size-24 flex items-center justify-center bg-emerald-50 rounded-full mb-6 text-emerald-600">
                      <Box className="size-12" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">No models added yet</h3>
                    <p className="text-muted-foreground mb-6">Add at least one model to continue</p>
                    <Button onClick={handleAddModel} size="lg">
                      <Plus className="mr-2 size-4" />
                      Add Your First Model
                    </Button>
                  </div>
                )}

                {projectForm.models && projectForm.models.length > 0 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {projectForm.models.map((model, index) => (
                        <Card
                          key={index}
                          className={`transition-all hover:shadow-lg ${
                            isModelValid(model) ? "border-emerald-500" : "border-destructive"
                          }`}
                        >
                          <CardHeader>
                            <div className="flex items-start justify-between">
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                {isModelValid(model) ? (
                                  <CheckCircle2 className="size-5 text-emerald-600 shrink-0" />
                                ) : (
                                  <XCircle className="size-5 text-destructive shrink-0" />
                                )}
                                <div className="flex-1 min-w-0">
                                  <CardTitle className="text-lg truncate">{model.name || `Model ${index + 1}`}</CardTitle>
                                  {model.description && (
                                    <CardDescription className="line-clamp-2 mt-1">{model.description}</CardDescription>
                                  )}
                                </div>
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <div className="flex items-center justify-between pt-4 border-t">
                              <div className="flex items-center gap-2">
                                <Badge variant={isModelValid(model) ? "default" : "destructive"}>
                                  {isModelValid(model) ? "Valid" : "Invalid"}
                                </Badge>
                                <span className="text-xs text-muted-foreground">
                                  {model.fields.length} {model.fields.length === 1 ? "attribute" : "attributes"}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleEditModel(index)}
                                  className="size-8"
                                  aria-label={`Edit ${model.name}`}
                                >
                                  <Pencil className="size-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setDeleteModelIndex(index)}
                                  className="size-8 text-destructive hover:text-destructive"
                                  aria-label={`Delete ${model.name}`}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>

                    <Button onClick={handleAddModel} variant="outline" className="w-full">
                      <Plus className="mr-2 size-4" />
                      Add Another Model
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button onClick={handleSubmit} size="lg" disabled={isSubmitting || projectIdExists}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 size-4" />
                    Create Project
                  </>
                )}
              </Button>
            </div>
      </div>

      <AlertDialog
        open={deleteModelIndex !== null}
        onOpenChange={(open: boolean) => {
          if (!open) setDeleteModelIndex(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Model</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &quot;{(projectForm.models && deleteModelIndex !== null ? projectForm.models[deleteModelIndex]?.name : null) || "this model"}&quot;? This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteModelIndex !== null && handleDeleteModel(deleteModelIndex)} className={buttonVariants({ variant: "destructive" })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ModelFormSidebar />
    </>
  )
}

export default function NewProjectPage() {
  const router = useRouter()
  const { loading } = useAuth()
  const { canCreateProject } = usePermissions()

  if (loading) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading" />
      </div>
    )
  }
  // Middleware already redirects other roles; this covers a stale identity or a client-side navigation.
  if (!canCreateProject) {
    return (
      <>
        <PageHeader title="Create Project" />
        <div className="mx-auto max-w-2xl p-4 lg:p-6">
          <EmptyState
            variant="no-permission"
            title="You can't create projects"
            description="Only administrators and project managers can create projects. Ask one of them to set one up for you."
            primaryAction={{ label: "Back to projects", onClick: () => router.push("/projects") }}
          />
        </div>
      </>
    )
  }

  return (
    <ModelFormStoreProvider>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        }
      >
        <NewProjectPageContent />
      </Suspense>
    </ModelFormStoreProvider>
  )
}
