/* eslint-disable @next/next/no-img-element */
"use client"

import { seg } from "@/lib/url"
import { useEffect, useMemo, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { mutate } from "swr"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Progress } from "@/components/ui/progress"
import { ArrowLeft, FileText, Loader2, Trash2, UploadCloud } from "lucide-react"
import { getModelLinks, uploadLinks, type LinkType } from "@/lib/api"
import { modelStatsKey } from "@/lib/swr-config"
import { notify } from "@/lib/notify"
import { useProject } from "@/contexts/project-context"
import { Gated } from "@/components/gated"
import { cn } from "@/lib/utils"

const ARCHIVED_REASON = "This project is archived and read-only"

interface UploadItem {
  id: string
  file: File
  name: string
  description: string
  previewUrl?: string
}

function stripExtension(filename: string): string {
  const idx = filename.lastIndexOf(".")
  return idx > 0 ? filename.slice(0, idx) : filename
}

function makeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

interface LinkUploadViewProps {
  type: LinkType
}

/**
 * Multi-file upload flow for a model's `protocols`/`images` links — port of `LinkUpload.vue`.
 * Client-side validates required + unique-within-type names (against both the current batch and
 * the model's existing links) before submitting, since the backend enforces
 * `(project_id, model_name, name, type)` uniqueness and aborts the whole batch on the first
 * violation.
 */
export function LinkUploadView({ type }: LinkUploadViewProps) {
  const params = useParams()
  const router = useRouter()
  const modelName = decodeURIComponent(params.modelName as string)
  const { projectId, isArchived, canEditData } = useProject()

  const typeLabel = type.charAt(0).toUpperCase() + type.slice(1)
  const backHref = `/projects/${seg(projectId)}/models/${seg(modelName)}/${type}`

  const [items, setItems] = useState<UploadItem[]>([])
  const [existingNames, setExistingNames] = useState<string[]>([])
  const [loadingExisting, setLoadingExisting] = useState(true)
  const [isDragging, setIsDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!projectId || !modelName) return
    let cancelled = false
    setLoadingExisting(true)
    // Pragmatic client-side pre-check, not a guarantee: this only catches duplicates among the
    // first 5000 existing links of this type. The backend's `(project_id, model_name, name, type)`
    // uniqueness constraint (409) is the authoritative backstop beyond any client-side cap.
    getModelLinks(projectId, modelName, { type, limit: 5000, offset: 0 })
      .then((res) => {
        if (cancelled) return
        setExistingNames((res.data || []).map((l) => l.name))
      })
      .catch((error) => {
        if (!cancelled) notify.error(error)
      })
      .finally(() => {
        if (!cancelled) setLoadingExisting(false)
      })
    return () => {
      cancelled = true
    }
  }, [projectId, modelName, type])

  // Latest items, so the unmount cleanup revokes the previews that are still selected.
  const itemsRef = useRef(items)
  useEffect(() => {
    itemsRef.current = items
  })
  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      })
    }
  }, [])

  const addFiles = (fileList: FileList | File[]) => {
    const newItems: UploadItem[] = Array.from(fileList).map((file) => ({
      id: makeId(),
      file,
      name: stripExtension(file.name),
      description: "",
      previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
    }))
    setItems((prev) => [...prev, ...newItems])
  }

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id)
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((i) => i.id !== id)
    })
  }

  const updateItem = (id: string, patch: Partial<Pick<UploadItem, "name" | "description">>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  }

  const nameCounts = useMemo(() => {
    const counts = new Map<string, number>()
    items.forEach((item) => {
      const key = item.name.trim().toLowerCase()
      if (!key) return
      counts.set(key, (counts.get(key) || 0) + 1)
    })
    return counts
  }, [items])

  const existingNameSet = useMemo(
    () => new Set(existingNames.map((n) => n.toLowerCase())),
    [existingNames]
  )

  const itemError = (item: UploadItem): string | null => {
    const trimmed = item.name.trim()
    if (!trimmed) return "Name is required"
    const key = trimmed.toLowerCase()
    if ((nameCounts.get(key) || 0) > 1) return "Duplicate name in this upload"
    if (existingNameSet.has(key)) return `"${trimmed}" already exists`
    return null
  }

  const hasErrors = items.length === 0 || items.some((item) => itemError(item) !== null)

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) addFiles(e.target.files)
    e.target.value = ""
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files)
  }

  const handleSubmit = async () => {
    if (!projectId || hasErrors) return

    setUploading(true)
    setProgress(0)
    try {
      const message = await uploadLinks(
        projectId,
        modelName,
        type,
        items.map((i) => i.file),
        items.map((i) => ({
          name: i.name.trim(),
          description: i.description.trim() || undefined,
        })),
        setProgress
      )
      notify.success(message || "Files uploaded")
      void mutate(modelStatsKey(projectId, modelName))
      router.push(backHref)
    } catch (error) {
      notify.error(error)
    } finally {
      setUploading(false)
    }
  }

  if (!canEditData) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-semibold">Upload {typeLabel}</h2>
            <p className="text-sm text-muted-foreground">
              Add one or more files to {modelName}. Each file needs a unique name.
            </p>
          </div>
          <Button variant="outline" onClick={() => router.push(backHref)}>
            <ArrowLeft className="size-4 mr-2" />
            Back
          </Button>
        </div>
        <Card className="p-10">
          <div className="flex flex-col items-center gap-2 text-center text-muted-foreground">
            <FileText className="size-8" />
            <p className="text-sm font-medium text-foreground">You don&apos;t have permission to upload here</p>
            <p className="text-sm">Uploading {type} requires data-edit access to this project.</p>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Upload {typeLabel}</h2>
          <p className="text-sm text-muted-foreground">
            Add one or more files to {modelName}. Each file needs a unique name.
          </p>
        </div>
        <Button variant="outline" onClick={() => router.push(backHref)} disabled={uploading}>
          <ArrowLeft className="size-4 mr-2" />
          Back
        </Button>
      </div>

      <Card className="p-6">
        {uploading ? (
          <div className="flex flex-col items-center gap-4 py-10 text-center">
            <Loader2 className="size-8 animate-spin text-muted-foreground" />
            <div className="w-full max-w-sm space-y-2">
              <Progress value={progress} />
              <p className="text-sm text-muted-foreground">Uploading… {progress}%</p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {isArchived && (
              <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                {ARCHIVED_REASON}: nothing can be uploaded until the project is unarchived.
              </p>
            )}
            <div
              onDragOver={(e) => {
                e.preventDefault()
                if (!isArchived) setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                if (isArchived) e.preventDefault()
                else handleDrop(e)
              }}
              className={cn(
                "flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-10 text-center transition-colors",
                isArchived && "pointer-events-none opacity-50",
                isDragging ? "border-primary bg-primary/5" : "hover:bg-muted/50"
              )}
            >
              <UploadCloud className="size-8 text-muted-foreground" />
              <p className="text-sm font-medium">Drop files here or click to browse</p>
              <p className="text-xs text-muted-foreground">
                Upload multiple {type} at once — you can edit each name and description below.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                disabled={isArchived}
                onClick={() => fileInputRef.current?.click()}
              >
                Choose files
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={type === "images" ? "image/*" : undefined}
                className="hidden"
                onChange={handleFileInputChange}
              />
            </div>

            {items.length > 0 && (
              <div className="space-y-4">
                {items.map((item) => {
                  const error = itemError(item)
                  return (
                    <Card key={item.id} className="p-4">
                      <div className="flex gap-4">
                        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                          {item.previewUrl ? (
                            <img
                              src={item.previewUrl}
                              alt={item.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <FileText className="size-8 text-muted-foreground" />
                          )}
                        </div>
                        <div className="flex-1 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 space-y-1">
                              <Label htmlFor={`name-${item.id}`}>Name</Label>
                              <Input
                                id={`name-${item.id}`}
                                value={item.name}
                                onChange={(e) => updateItem(item.id, { name: e.target.value })}
                                aria-invalid={Boolean(error)}
                                className={cn(error && "border-destructive")}
                              />
                              {error && <p className="text-xs text-destructive">{error}</p>}
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removeItem(item.id)}
                            >
                              <Trash2 className="size-4 text-destructive" />
                            </Button>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor={`description-${item.id}`}>
                              Description (optional)
                            </Label>
                            <Textarea
                              id={`description-${item.id}`}
                              value={item.description}
                              onChange={(e) =>
                                updateItem(item.id, { description: e.target.value })
                              }
                              placeholder="File description"
                              rows={2}
                            />
                          </div>
                          <p className="text-xs text-muted-foreground truncate">
                            {item.file.name} · {(item.file.size / 1024).toFixed(1)} KB
                          </p>
                        </div>
                      </div>
                    </Card>
                  )
                })}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t pt-4">
              <p className="mr-auto text-sm text-muted-foreground">
                {items.length} file{items.length !== 1 ? "s" : ""} selected
                {loadingExisting && " · checking existing names…"}
              </p>
              <Button variant="outline" onClick={() => router.push(backHref)}>
                Cancel
              </Button>
              <Gated allowed={true} disabledReason={isArchived ? ARCHIVED_REASON : null}>
                <Button onClick={() => void handleSubmit()} disabled={hasErrors || loadingExisting}>
                  <UploadCloud className="size-4 mr-2" />
                  Upload
                </Button>
              </Gated>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
