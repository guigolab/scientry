/* eslint-disable @next/next/no-img-element */
"use client"

import { safeDecode, seg } from "@/lib/url"
import { useCallback, useEffect, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { mutate } from "swr"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Download,
  Eye,
  FileArchive,
  FileText,
  Image as ImageIcon,
  Loader2,
  Search,
  Trash2,
  Upload,
} from "lucide-react"
import {
  deleteLink,
  downloadFile,
  downloadLinksZip,
  getModelLinks,
  type FileModelLink,
  type LinkType,
} from "@/lib/api"
import { modelStatsKey } from "@/lib/swr-config"
import { lastPageOffset } from "@/lib/utils"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { notify } from "@/lib/notify"
import { useProject } from "@/contexts/project-context"
import { Gated } from "@/components/gated"
import { EmptyState, LoadFailed } from "@/components/empty-state"
import { resolveUrl } from "@/lib/api-client"
import { useRegisterShortcuts } from "@/components/keyboard-shortcuts-provider"

const ARCHIVED_REASON = "This project is archived and read-only"
const PAGE_SIZE_OPTIONS = [12, 24, 48]

function fileUrl(hash: string, inline = false): string {
  return resolveUrl(`/api/files/${encodeURIComponent(hash)}/download${inline ? "?inline=true" : ""}`)
}

function isPdf(link: FileModelLink): boolean {
  return (link.extension || "").toLowerCase() === "pdf"
}

function canPreview(type: LinkType, link: FileModelLink): boolean {
  return type === "images" || isPdf(link)
}

function formatDate(date: FileModelLink["created"]): string {
  if (!date) return ""
  const raw = typeof date === "object" && "$date" in date ? date.$date : date
  const parsed = new Date(raw as string | number)
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toLocaleDateString()
}

function fileName(link: FileModelLink): string {
  return link.extension ? `${link.name}.${link.extension}` : link.name
}

interface LinksViewProps {
  type: LinkType
}

/**
 * Shared grid view for a model's `protocols` or `images` links (and, generically, any future
 * `LinkType`) — search, pagination, preview, download, delete, and bulk zip download. Ported
 * from the Vue `Links.vue` / `LinkDetailsCard.vue` pair.
 */
export function LinksView({ type }: LinksViewProps) {
  const params = useParams()
  const router = useRouter()
  const modelName = safeDecode(params.modelName as string)
  const { projectId, isArchived, canEditData } = useProject()
  const searchInputRef = useRef<HTMLInputElement>(null)

  const goUpload = () => {
    router.push(`/projects/${seg(projectId)}/models/${seg(modelName)}/upload/${type}`)
  }

  useRegisterShortcuts({
    focusSearch: () => searchInputRef.current?.focus(),
    createNew: canEditData && !isArchived ? goUpload : undefined,
    labels: {
      focusSearch: `Focus ${type} search`,
      createNew: `Upload ${type === "images" ? "image" : "protocol"}`,
    },
  })

  const typeLabel = type.charAt(0).toUpperCase() + type.slice(1)

  const [links, setLinks] = useState<FileModelLink[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search, 400)
  const [offset, setOffset] = useState(0)
  const [limit, setLimit] = useState(12)
  const [downloadingZip, setDownloadingZip] = useState(false)
  const [downloadingHash, setDownloadingHash] = useState<string | null>(null)

  const [previewLink, setPreviewLink] = useState<FileModelLink | null>(null)
  const [linkToDelete, setLinkToDelete] = useState<FileModelLink | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const fetchIdRef = useRef(0)
  const fetchLinks = useCallback(async () => {
    if (!projectId || !modelName) return
    // Responses for superseded searches/pages must not overwrite newer results.
    const fetchId = ++fetchIdRef.current
    try {
      setLoading(true)
      const data = await getModelLinks(projectId, modelName, {
        type,
        filter: debouncedSearch || undefined,
        offset,
        limit,
      })
      if (fetchId !== fetchIdRef.current) return
      if (!data.data?.length && offset > 0 && data.total > 0) {
        setOffset(lastPageOffset(data.total, limit))
        return
      }
      setLinks(data.data || [])
      setTotal(data.total || 0)
      setLoadFailed(false)
    } catch (error) {
      if (fetchId !== fetchIdRef.current) return
      notify.error(error)
      setLinks([])
      setTotal(0)
      setLoadFailed(true)
    } finally {
      if (fetchId === fetchIdRef.current) setLoading(false)
    }
  }, [projectId, modelName, type, debouncedSearch, offset, limit])

  useEffect(() => {
    fetchLinks()
  }, [fetchLinks])

  useEffect(() => {
    setOffset(0)
  }, [debouncedSearch, type])

  const refresh = useCallback(async () => {
    await fetchLinks()
    if (projectId) {
      // Nav tab badges (model layout) subscribe to the same SWR key.
      void mutate(modelStatsKey(projectId, modelName))
    }
  }, [fetchLinks, projectId, modelName])

  const handleDownload = async (link: FileModelLink) => {
    try {
      setDownloadingHash(link.hash)
      await downloadFile(link.hash, fileName(link))
    } catch (error) {
      notify.error(error)
    } finally {
      setDownloadingHash(null)
    }
  }

  const handleDownloadZip = async () => {
    if (!projectId) return
    try {
      setDownloadingZip(true)
      await downloadLinksZip(projectId, modelName, type)
    } catch (error) {
      notify.error(error)
    } finally {
      setDownloadingZip(false)
    }
  }

  const confirmDelete = (link: FileModelLink) => {
    setLinkToDelete(link)
    setDeleteOpen(true)
  }

  const handleDelete = async () => {
    if (!projectId || !linkToDelete) return
    try {
      setDeleting(true)
      const message = await deleteLink(projectId, modelName, type, linkToDelete.name)
      notify.success(message)
      setDeleteOpen(false)
      setLinkToDelete(null)
      await refresh()
    } catch (error) {
      notify.error(error)
    } finally {
      setDeleting(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))
  const currentPage = Math.floor(offset / limit) + 1

  const handlePageSizeChange = (value: string) => {
    setLimit(Number(value))
    setOffset(0)
  }

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="relative w-full md:w-72">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input
              ref={searchInputRef}
              placeholder={`Search ${type}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
              aria-label={`Search ${type}`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              onClick={() => void handleDownloadZip()}
              disabled={total === 0 || downloadingZip}
            >
              {downloadingZip ? (
                <Loader2 className="size-4 mr-2 animate-spin" />
              ) : (
                <FileArchive className="size-4 mr-2" />
              )}
              Download all as zip
            </Button>
            <Gated allowed={canEditData} disabledReason={isArchived ? ARCHIVED_REASON : null}>
              <Button onClick={goUpload}>
                <Upload className="size-4 mr-2" />
                Upload {typeLabel}
              </Button>
            </Gated>
          </div>
        </div>
      </Card>

      <Card className="p-4">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : links.length === 0 ? (
          loadFailed ? (
            <LoadFailed what={`the ${type}`} onRetry={fetchLinks} />
          ) : debouncedSearch ? (
            <EmptyState
              variant="no-results"
              icon={type === "images" ? ImageIcon : FileText}
              title="No results found"
              description={`No ${type} match your search "${debouncedSearch}".`}
              primaryAction={{ label: "Clear search", onClick: () => setSearch("") }}
              className="border-0 bg-transparent"
            />
          ) : !canEditData ? (
            <EmptyState
              variant="no-permission"
              icon={type === "images" ? ImageIcon : FileText}
              title={`No ${type} yet`}
              description="You don't have permission to upload. Ask a project admin or contributor."
              className="border-0 bg-transparent"
            />
          ) : (
            <EmptyState
              variant="no-data"
              icon={type === "images" ? ImageIcon : FileText}
              title={`No ${type} yet`}
              description={
                type === "images"
                  ? "Start adding images to your model to visualize your data."
                  : "Add protocols to document your research methods and procedures."
              }
              primaryAction={
                !isArchived
                  ? {
                      label: `Upload your first ${type === "images" ? "image" : "protocol"}`,
                      onClick: goUpload,
                    }
                  : undefined
              }
              className="border-0 bg-transparent"
            />
          )
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {links.map((link) => {
                const previewable = canPreview(type, link)
                return (
                  <Card key={link.name} className="overflow-hidden flex flex-col py-0 gap-0">
                    <button
                      type="button"
                      onClick={() => previewable && setPreviewLink(link)}
                      disabled={!previewable}
                      aria-label={`Preview ${link.name}`}
                      className="group relative aspect-video w-full bg-muted flex items-center justify-center overflow-hidden disabled:cursor-default"
                    >
                      {type === "images" ? (
                        <img
                          src={fileUrl(link.hash)}
                          alt={link.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <FileText className="size-10 text-muted-foreground" />
                      )}
                      {previewable && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all group-hover:bg-black/40 group-hover:opacity-100">
                          <Eye className="size-6 text-white" />
                        </span>
                      )}
                      <Badge variant="secondary" className="absolute bottom-2 right-2 text-[10px]">
                        {(link.extension || "").toUpperCase()}
                      </Badge>
                    </button>
                    <CardContent className="flex flex-1 flex-col gap-1 pt-4">
                      <p className="font-medium truncate" title={link.name}>
                        {link.name}
                      </p>
                      <p className="text-sm text-muted-foreground line-clamp-2 min-h-10">
                        {link.description || "No description available"}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-1">
                        {link.created_by && <Badge variant="outline">{link.created_by}</Badge>}
                        {formatDate(link.created) && (
                          <span>{formatDate(link.created)}</span>
                        )}
                      </div>
                    </CardContent>
                    <CardFooter className="flex items-center justify-between gap-2 border-t py-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleDownload(link)}
                        disabled={downloadingHash === link.hash}
                      >
                        {downloadingHash === link.hash ? (
                          <Loader2 className="size-4 mr-2 animate-spin" />
                        ) : (
                          <Download className="size-4 mr-2" />
                        )}
                        Download
                      </Button>
                      <Gated
                        allowed={canEditData}
                        disabledReason={isArchived ? ARCHIVED_REASON : null}
                      >
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => confirmDelete(link)}
                          aria-label={`Delete ${fileName(link)}`}
                        >
                          <Trash2 className="size-4 text-destructive" aria-hidden />
                        </Button>
                      </Gated>
                    </CardFooter>
                  </Card>
                )
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <p className="text-sm text-muted-foreground">
                Showing {offset + 1} to {Math.min(offset + limit, total)} of {total} {type}
              </p>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground whitespace-nowrap">Per page</span>
                  <Select value={String(limit)} onValueChange={handlePageSizeChange}>
                    <SelectTrigger className="w-20" aria-label="Per page">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAGE_SIZE_OPTIONS.map((size) => (
                        <SelectItem key={size} value={String(size)}>
                          {size}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOffset(Math.max(0, offset - limit))}
                    disabled={offset === 0}
                  >
                    Previous
                  </Button>
                  <span className="text-sm text-muted-foreground whitespace-nowrap">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOffset(offset + limit)}
                    disabled={offset + limit >= total}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Preview dialog: images render inline, PDFs render in an iframe */}
      <Dialog open={!!previewLink} onOpenChange={(open) => !open && setPreviewLink(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewLink?.name}</DialogTitle>
            {previewLink?.description && (
              <DialogDescription>{previewLink.description}</DialogDescription>
            )}
          </DialogHeader>
          {previewLink && type === "images" ? (
            <img
              src={fileUrl(previewLink.hash)}
              alt={previewLink.name}
              className="max-h-[70vh] w-full rounded-md object-contain"
            />
          ) : previewLink ? (
            <iframe
              src={fileUrl(previewLink.hash, true)}
              title={previewLink.name}
              className="h-[70vh] w-full rounded-md border"
            />
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => previewLink && void handleDownload(previewLink)}
            >
              <Download className="size-4 mr-2" />
              Download
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={(open) => !deleting && setDeleteOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="size-5 text-destructive" />
              Delete {linkToDelete && type === "images" ? "image" : "protocol"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              You are about to permanently delete{" "}
              <span className="font-medium text-foreground">{linkToDelete?.name}</span>. This
              action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => void handleDelete()}
              disabled={deleting}
            >
              {deleting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete"
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
