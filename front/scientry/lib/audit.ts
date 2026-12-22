import type { AuditLog } from "@/types"

/** Mirrors `server/db/enums.py::Actions`. */
export const AUDIT_ACTIONS = [
  "create",
  "update",
  "delete",
  "archive",
  "unarchive",
  "clone",
  "upload",
  "download",
] as const

/** Mirrors `server/db/enums.py::DocumentTypes`. */
export const AUDIT_DOCUMENT_TYPES = ["project", "model", "record", "file_link"] as const

export function getActionBadgeVariant(
  action: string
): "default" | "secondary" | "destructive" | "outline" {
  const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    create: "default",
    update: "secondary",
    delete: "destructive",
    archive: "outline",
    unarchive: "outline",
    clone: "default",
    upload: "default",
    download: "outline",
  }
  return variants[action] || "default"
}

/** Handles both plain ISO strings and MongoDB extended JSON (`{ $date: "..." }`). */
export function formatAuditTimestamp(date: string | { $date: string } | undefined): string {
  if (!date) return "N/A"
  const dateString = typeof date === "object" && date !== null && "$date" in date ? date.$date : date
  if (typeof dateString !== "string") return "N/A"
  const parsed = new Date(dateString)
  if (Number.isNaN(parsed.getTime())) return "N/A"
  return parsed.toLocaleString("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

/**
 * Best-effort link from an audit log entry to the document it references. `model_name` isn't a
 * top-level audit log field, so for record/file_link entries it's read out of whichever
 * before/after snapshot is available; entries created before that data existed (or for documents
 * since deleted) fall back to the project page.
 */
export function getAuditLogHref(log: AuditLog): string | null {
  const modelName =
    (log.new_object?.model_name as string | undefined) ??
    (log.previous_object?.model_name as string | undefined)

  switch (log.document_type) {
    case "project":
      return `/projects/${log.document_id}`
    case "model":
      return log.project_id ? `/projects/${log.project_id}/models/${log.document_id}` : null
    case "record":
      if (modelName && log.project_id) {
        return `/projects/${log.project_id}/models/${modelName}/records`
      }
      return log.project_id ? `/projects/${log.project_id}` : null
    case "file_link":
      if (modelName && log.project_id) {
        return `/projects/${log.project_id}/models/${modelName}`
      }
      return log.project_id ? `/projects/${log.project_id}` : null
    default:
      return log.project_id ? `/projects/${log.project_id}` : null
  }
}

/** "5m ago" style label. Accepts ISO strings, `{ $date: iso | epochMs }` or epoch ms; invalid -> "N/A". */
export function formatTimeAgo(
  value: string | number | { $date: string | number } | undefined | null,
  now: number = Date.now()
): string {
  const raw = typeof value === "object" && value !== null && "$date" in value ? value.$date : value
  if (raw === undefined || raw === null || raw === "") return "N/A"
  const ms = new Date(raw).getTime()
  if (Number.isNaN(ms)) return "N/A"
  const seconds = Math.max(0, Math.floor((now - ms) / 1000))
  if (seconds < 60) return "Just now"
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}
