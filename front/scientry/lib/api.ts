// API utilities — all requests go through apiFetch (CSRF, credentials, ApiError)

import { apiFetch, extractMessage, handleUnauthorized, resolveUrl, ApiError } from "./api-client"
import { getCookie } from "./cookies"
import type {
  ProjectSchema,
  ResearchModel,
  ResearchFilter,
  ProjectsResponse,
  ModelResponse,
  AuditLog,
  AuditLogsResponse,
  User,
  UsersResponse,
  ResearchRecord,
  RecordsResponse,
  LinkType,
  FileModelLink,
  LinksResponse,
} from "@/types"

// Re-export types for existing `@/lib/api` imports
export type {
  ProjectSchema,
  ResearchModel,
  ResearchFilter,
  ProjectsResponse,
  ModelResponse,
  AuditLog,
  AuditLogsResponse,
  User,
  UsersResponse,
  ResearchRecord,
  RecordsResponse,
  LinkType,
  FileModelLink,
  LinksResponse,
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export async function login(name: string, password: string): Promise<User> {
  return apiFetch<User>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ name, password }),
  })
}

export async function logout(): Promise<void> {
  await apiFetch("/api/auth/logout", { method: "GET" })
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

/** `cookies` is only needed when calling from a Server Component (see `apiFetch`'s doc comment). */
export async function fetchProjects(
  params: {
    offset?: number
    limit?: number
    filter?: string
    archived?: boolean | string
    /** Also return model_count / record_count per project (costs two aggregations: ask only where shown). */
    counts?: boolean
  },
  userRole: string,
  userName: string,
  cookies?: string
): Promise<ProjectsResponse> {
  const queryParams = new URLSearchParams()
  if (params.offset !== undefined) queryParams.set("offset", String(params.offset))
  if (params.limit !== undefined) queryParams.set("limit", String(params.limit))
  if (params.filter) queryParams.set("filter", params.filter)
  if (params.archived !== undefined) queryParams.set("archived", String(params.archived))
  if (params.counts) queryParams.set("counts", "true")

  const endpoint =
    userRole === "admin"
      ? `/api/projects?${queryParams.toString()}`
      : `/api/users/${encodeURIComponent(userName)}/projects?${queryParams.toString()}`

  return apiFetch<ProjectsResponse>(endpoint, { method: "GET", cookies })
}

export async function validateProject(projectId: string): Promise<boolean> {
  try {
    await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/schema`, { method: "GET" })
    return true
  } catch {
    return false
  }
}

export async function createProject(project: ProjectSchema): Promise<string> {
  const data = await apiFetch<unknown>("/api/projects", {
    method: "POST",
    body: JSON.stringify(project),
  })
  return extractMessage(data, "Project created successfully")
}

/** `cookies` is only needed when calling from a Server Component (see `apiFetch`'s doc comment). */
export async function getProjectSchema(
  projectId: string,
  cookies?: string
): Promise<ProjectSchema & { models: ResearchModel[] }> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}/schema`, { method: "GET", cookies })
}

export async function getProject(
  projectId: string,
  cookies?: string
): Promise<{
  project_id: string
  name: string
  version: string
  description?: string
  archived: boolean
}> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}`, { method: "GET", cookies })
}

export async function archiveProject(projectId: string): Promise<{ message: string }> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}/archive`, { method: "PATCH" })
}

export async function unarchiveProject(projectId: string): Promise<{ message: string }> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}/unarchive`, { method: "PATCH" })
}

/** Only the description of a project can change (name and version are part of its id). */
export async function updateProject(projectId: string, description: string): Promise<string> {
  const data = await apiFetch<unknown>(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: "PUT",
    body: JSON.stringify({ description }),
  })
  return extractMessage(data, "Project updated")
}

/** Admins only, archived projects only: removes the project, its models, records and files (audit history stays). */
export async function deleteProject(projectId: string): Promise<string> {
  const data = await apiFetch<unknown>(`/api/projects/${encodeURIComponent(projectId)}`, { method: "DELETE" })
  return extractMessage(data, "Project deleted")
}

export async function lookupProject(projectId: string): Promise<Record<string, number>> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}/lookup`, { method: "GET" })
}

/** Records, images, protocols and analysis files of every model in one request (replaces one lookup per model). */
export async function lookupProjectDetail(
  projectId: string
): Promise<Record<string, { records: number; images: number; protocols: number; analysis: number }>> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}/lookup?detail=true`, { method: "GET" })
}

export async function getModelStats(
  projectId: string,
  modelName: string
): Promise<{ records: number; protocols: number; images: number; analysis: number }> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/lookup`, { method: "GET" })
}

/**
 * Global counts across every project/model/record/file the backend knows about
 * (`stats_service.lookup_data` — NOT scoped by the caller's role or project access, matching
 * the Vue dashboard's unconditional use of this endpoint). One request replaces the old
 * per-project `lookupProject` N+1 loop on the dashboard.
 */
export async function globalLookup(): Promise<{
  projects: number
  models: number
  records: number
  images: number
  protocols: number
}> {
  return apiFetch("/api/lookup", { method: "GET" })
}

export async function createModel(projectId: string, model: ResearchModel): Promise<void> {
  await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/models`, {
    method: "POST",
    body: JSON.stringify(model),
  })
}

export async function updateModel(
  projectId: string,
  modelName: string,
  model: ResearchModel,
  override: boolean
): Promise<string> {
  const data = await apiFetch<unknown>(`/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}`, {
    method: "PUT",
    // Explicit null clears the parent (an omitted key keeps it). Never send null on create: POST rejects it.
    body: JSON.stringify({ ...model, reference_model: model.reference_model ?? null, override }),
  })
  return extractMessage(data, "Model updated successfully")
}

export async function deleteModel(projectId: string, modelName: string): Promise<string> {
  const data = await apiFetch<unknown>(`/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}`, {
    method: "DELETE",
  })
  return extractMessage(data, "Model deleted successfully")
}

export async function getRelatedModelsRecordCount(
  projectId: string,
  modelName: string
): Promise<Record<string, number>> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/related_models_count`, {
    method: "GET",
  })
}

export async function getRecordStats(
  field: string,
  params: { project_id?: string; model_name?: string; [key: string]: unknown }
): Promise<Record<string, number>> {
  const queryParams = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      queryParams.set(key, String(value))
    }
  })

  return apiFetch(`/api/records/stats/${encodeURIComponent(field)}?${queryParams.toString()}`, { method: "GET" })
}

/**
 * Distribution of values for `field` scoped to a single model, e.g. for filter-value pickers.
 * Uses `.../models/{name}/stats/{field}` (stats_controller.ModelStatsApi) — do NOT use the
 * legacy `.../projects/{id}/{model}/stats/{field}` path, which queries `project=` instead of
 * `project_id=` and is always empty (see master plan quirk #3).
 */
export async function getModelFieldStats(
  projectId: string,
  modelName: string,
  field: string,
  params: Record<string, unknown> = {}
): Promise<Record<string, number>> {
  const queryParams = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      queryParams.set(key, String(value))
    }
  })

  return apiFetch(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/stats/${encodeURIComponent(field)}?${queryParams.toString()}`,
    { method: "GET" }
  )
}

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------

export interface AuditLogQueryParams {
  projectId?: string
  documentType?: string
  documentId?: string
  user?: string
  /** Backend `Actions` enum value, e.g. "create" | "update" | "delete" | "archive" | "unarchive" | "clone" | "upload" | "download". */
  action?: string
  /** Inclusive lower bound (ISO date/datetime string) on `timestamp`. */
  from?: string
  /** Inclusive upper bound (ISO date/datetime string) on `timestamp`. */
  to?: string
  limit?: number
  offset?: number
  sortOrder?: string
}

function buildAuditLogQuery(params: AuditLogQueryParams): URLSearchParams {
  const queryParams = new URLSearchParams()
  if (params.projectId) queryParams.set("project_id", params.projectId)
  if (params.documentType) queryParams.set("document_type", params.documentType)
  if (params.documentId) queryParams.set("document_id", params.documentId)
  if (params.user) queryParams.set("user", params.user)
  if (params.action) queryParams.set("action", params.action)
  if (params.from) queryParams.set("timestamp__gte", params.from)
  if (params.to) queryParams.set("timestamp__lte", params.to)
  if (params.limit !== undefined) queryParams.set("limit", String(params.limit))
  if (params.offset !== undefined) queryParams.set("offset", String(params.offset))
  if (params.sortOrder) {
    // Backend `data.get_sort` ignores sort_order unless sort_column is also present.
    queryParams.set("sort_column", "timestamp")
    queryParams.set("sort_order", params.sortOrder)
  }
  return queryParams
}

/**
 * Global audit log feed — admin-only (`AuditLogsAPI`, `GET /audit-logs`). `cookies` is only
 * needed when calling from a Server Component (see `apiFetch`'s doc comment).
 */
export async function getAuditLogs(
  params: AuditLogQueryParams,
  cookies?: string
): Promise<AuditLogsResponse> {
  const queryParams = buildAuditLogQuery(params)
  return apiFetch(`/api/audit-logs?${queryParams.toString()}`, { method: "GET", cookies })
}

/**
 * Project-scoped audit log feed (`ProjectAuditLogsAPI`, `GET /projects/{id}/audit-logs`) —
 * gated by project access (member or admin), not admin-only, so any project member can see it.
 * `project_id` is carried in the URL path; the backend (`get_project_audit_logs`) merges it into
 * the query itself, so it does not need to be repeated in `params`. Uses snake_case wire params
 * (`document_type`, `sort_order`, etc.) — the Vue client's equivalent passed `projectId`/`sortOrder`
 * literally, which the backend silently ignored, breaking project-scoped filtering.
 */
export async function getProjectAuditLogs(
  projectId: string,
  params: Omit<AuditLogQueryParams, "projectId"> = {}
): Promise<AuditLogsResponse> {
  const queryParams = buildAuditLogQuery(params)
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}/audit-logs?${queryParams.toString()}`, {
    method: "GET",
  })
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

/** `cookies` is only needed when calling from a Server Component (see `apiFetch`'s doc comment). */
export async function getUsers(
  params: {
    offset?: number
    limit?: number
    filter?: string
  },
  cookies?: string
): Promise<UsersResponse> {
  const queryParams = new URLSearchParams()
  if (params.offset !== undefined) queryParams.set("offset", String(params.offset))
  if (params.limit !== undefined) queryParams.set("limit", String(params.limit))
  if (params.filter) queryParams.set("filter", params.filter)

  return apiFetch(`/api/users?${queryParams.toString()}`, { method: "GET", cookies })
}

/**
 * Whether a username is already taken, via `GET /users/{name}` (`UsersApi.get`). The endpoint
 * 404s when no such user exists and returns the user document (200) when it does — this
 * distinguishes "available" from "taken" without leaking the account beyond a boolean.
 */
export async function checkUserExists(name: string): Promise<boolean> {
  try {
    await apiFetch(`/api/users/${encodeURIComponent(name)}`, { method: "GET" })
    return true
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return false
    throw error
  }
}

export async function createUser(user: User): Promise<string> {
  const data = await apiFetch<unknown>("/api/users", {
    method: "POST",
    body: JSON.stringify(user),
  })
  return extractMessage(data, "User created successfully")
}

export async function updateUser(userName: string, user: User): Promise<string> {
  const data = await apiFetch<unknown>(`/api/users/${encodeURIComponent(userName)}`, {
    method: "PUT",
    body: JSON.stringify(user),
  })
  return extractMessage(data, "User updated successfully")
}

/** Changes the signed-in user's own password (the current one is required). */
export async function changePassword(
  userName: string,
  currentPassword: string,
  newPassword: string
): Promise<string> {
  const data = await apiFetch<unknown>(`/api/users/${encodeURIComponent(userName)}/password`, {
    method: "PUT",
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  })
  return extractMessage(data, "Password changed")
}

export async function deleteUser(userName: string): Promise<string> {
  const data = await apiFetch<unknown>(`/api/users/${encodeURIComponent(userName)}`, {
    method: "DELETE",
  })
  return extractMessage(data, "User deleted successfully")
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

export async function getRecords(
  projectId: string,
  modelName: string,
  params: {
    offset?: number
    limit?: number
    sort_column?: string
    sort_order?: string
    [key: string]: unknown
  }
): Promise<RecordsResponse> {
  const queryParams = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      queryParams.set(key, String(value))
    }
  })

  return apiFetch(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/records?${queryParams.toString()}`,
    { method: "GET" }
  )
}

export async function createRecord(
  projectId: string,
  modelName: string,
  recordData: Record<string, any>
): Promise<string> {
  const data = await apiFetch<unknown>(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/records`,
    {
      method: "POST",
      body: JSON.stringify(recordData),
    }
  )
  return extractMessage(data, "Record created successfully")
}

export async function updateRecord(
  projectId: string,
  modelName: string,
  recordId: string,
  recordData: Record<string, any>
): Promise<string> {
  const data = await apiFetch<unknown>(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/records/${encodeURIComponent(recordId)}`,
    {
      method: "PUT",
      body: JSON.stringify(recordData),
    }
  )
  return extractMessage(data, "Record updated successfully")
}

export async function deleteRecord(
  projectId: string,
  modelName: string,
  recordId: string
): Promise<string> {
  const data = await apiFetch<unknown>(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/records/${encodeURIComponent(recordId)}`,
    { method: "DELETE" }
  )
  return extractMessage(data, "Record deleted successfully")
}

/**
 * Records in `modelName` whose `reference_id` matches `recordId`. Call this with each of the
 * *child* model names (models whose `reference_model === recordId`'s own model) to preview what
 * the backend's cascading delete (`ResearchItem.objects(project_id, reference_id=item_id).delete()`)
 * will remove. Do NOT call `POST .../records/{id}/related_records` — that duplicates record
 * creation and ignores the path id (see master plan quirk #5).
 */
export async function getRelatedRecords(
  projectId: string,
  modelName: string,
  recordId: string,
  params: { offset?: number; limit?: number } = {}
): Promise<RecordsResponse> {
  const queryParams = new URLSearchParams()
  if (params.offset !== undefined) queryParams.set("offset", String(params.offset))
  if (params.limit !== undefined) queryParams.set("limit", String(params.limit))

  return apiFetch(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/records/${encodeURIComponent(recordId)}/related_records?${queryParams.toString()}`,
    { method: "GET" }
  )
}

/** Bulk delete-all for a model's records. Behind a typed (Level 3) confirmation in the UI. */
export async function deleteRecords(projectId: string, modelName: string): Promise<string> {
  const data = await apiFetch<unknown>(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/records`,
    { method: "DELETE" }
  )
  return extractMessage(data, "Records deleted successfully")
}

/** Deletes only the chosen records (and their child records); `deleteRecords` above deletes every record. */
export async function deleteSelectedRecords(
  projectId: string,
  modelName: string,
  itemIds: string[]
): Promise<string> {
  const data = await apiFetch<unknown>(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/records`,
    { method: "DELETE", body: JSON.stringify({ item_ids: itemIds }) }
  )
  return extractMessage(data, "Records deleted successfully")
}

// ---------------------------------------------------------------------------
// TSV import / export
// ---------------------------------------------------------------------------

export interface TsvUploadParams {
  file: File
  /** Model field key -> TSV column name. */
  map: Record<string, string>
  /** Ordered TSV columns that compose the reference model's composite id (required iff the model has a reference_model). */
  referenceFields?: string[]
  behaviour: "SKIP" | "UPDATE"
}

/** One hour, matching the Vue client's dedicated upload timeout for large files. */
const UPLOAD_TIMEOUT_MS = 60 * 60 * 1000

/**
 * Uploads a TSV file to `POST .../records/upload` (upload_service.upload_tsv). Uses
 * `XMLHttpRequest` directly (rather than `apiFetch`/`fetch`) so real upload progress can be
 * reported via `onProgress`, matching the Vue client's progress bar.
 */
export function uploadRecordsTsv(
  projectId: string,
  modelName: string,
  params: TsvUploadParams,
  onProgress?: (percent: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const formData = new FormData()
    formData.append("file", params.file)
    formData.append("map", JSON.stringify(params.map))
    formData.append("referenceFields", JSON.stringify(params.referenceFields ?? []))
    formData.append("behaviour", params.behaviour)

    const xhr = new XMLHttpRequest()
    xhr.open(
      "POST",
      resolveUrl(`/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/records/upload`),
      true
    )
    xhr.withCredentials = true
    xhr.timeout = UPLOAD_TIMEOUT_MS

    const csrfToken = getCookie("csrf_access_token")
    if (csrfToken) {
      xhr.setRequestHeader("X-CSRF-TOKEN", csrfToken)
    }

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded * 100) / event.total))
        }
      }
    }

    xhr.onload = () => {
      let body: unknown = null
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null
      } catch {
        body = xhr.responseText
      }

      if (xhr.status === 401) {
        handleUnauthorized()
        reject(new ApiError("Session expired, please sign in again", 401))
        return
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(extractMessage(body, `Upload failed (${xhr.status})`), xhr.status))
        return
      }

      resolve(extractMessage(body, "Upload complete"))
    }

    xhr.onerror = () => reject(new ApiError("Network error during upload", 0))
    xhr.ontimeout = () => reject(new ApiError("Upload timed out", 0))

    xhr.send(formData)
  })
}

/**
 * Downloads `GET .../records?format=tsv&fields=...` as a blob and triggers a browser download
 * named `{modelName}_report.tsv`. `filters` should already be in the `field__operator=value`
 * query-param convention used by `getRecords` (pass the records page's active filter params to
 * forward the "apply current filters" toggle); reference-chain fields use dot notation, e.g.
 * `parent_model.field_key`.
 */
export async function downloadRecordsTsv(
  projectId: string,
  modelName: string,
  params: { fields: string[]; filters?: Record<string, unknown> }
): Promise<void> {
  const queryParams = new URLSearchParams()
  queryParams.set("format", "tsv")
  queryParams.set("fields", params.fields.join(","))

  if (params.filters) {
    Object.entries(params.filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        queryParams.set(key, String(value))
      }
    })
  }

  const response = await fetch(
    resolveUrl(`/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/records?${queryParams.toString()}`),
    { method: "GET", credentials: "include" }
  )

  if (response.status === 401) {
    handleUnauthorized()
    throw new ApiError("Session expired, please sign in again", 401)
  }

  if (!response.ok) {
    let message = response.statusText || `Export failed (${response.status})`
    try {
      const body = await response.json()
      message = extractMessage(body, message)
    } catch {
      // Non-JSON error body (e.g. plain text) — fall back to statusText.
    }
    throw new ApiError(message, response.status)
  }

  const blob = await response.blob()
  const href = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = href
  link.download = `${modelName}_report.tsv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(href)
}

/** Downloads only the chosen records as TSV (`POST .../records/export`: a long id list does not fit in a URL). */
export async function downloadSelectedRecordsTsv(
  projectId: string,
  modelName: string,
  itemIds: string[]
): Promise<void> {
  const tsv = await apiFetch<string>(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/records/export`,
    { method: "POST", body: JSON.stringify({ item_ids: itemIds, format: "tsv" }) }
  )
  const href = URL.createObjectURL(new Blob([tsv], { type: "text/tab-separated-values" }))
  const link = document.createElement("a")
  link.href = href
  link.download = `${modelName}_selected.tsv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(href)
}

// ---------------------------------------------------------------------------
// Links (protocols / images / analysis files)
// ---------------------------------------------------------------------------
//
// Backend contract (verified against server/rest/links/{link_controller,link_service}.py,
// server/rest/file/{file_controller,file_service}.py, server/db/models.py FileLink, and
// server/db/enums.py LinkType):
//   GET    /api/projects/{project_id}/models/{model_name}/links
//            ?type=images|protocols|analysis&filter=&offset=&limit=&sort_column=&sort_order=
//            -> { total, data: FileModelLink[] }  (default json format; sort param names match
//               getRecords's sort_column/sort_order convention, NOT sort_field)
//   POST   /api/projects/{project_id}/models/{model_name}/links  (multipart)
//            files=<File> (repeated), metadata[{idx}][name|description|type] (index-aligned with
//            files) -> { message } — enforces (project_id, model_name, name, type) uniqueness,
//            raising 400 on the first duplicate/invalid file (files before it in the batch are
//            already persisted, hence the client-side pre-submit uniqueness check).
//   DELETE /api/projects/{project_id}/models/{model_name}/links/{type}/{name} -> message string
//   GET    /api/files/{hash}/download -> raw file (attachment; server-side filename is
//            `{hash}.{ext}`, so the client renames via the blob download pattern)
//   GET    /api/projects/{project_id}/models/{model_name}/files/{type}/download -> zip of all
//            links of that type for the model

export async function getModelLinks(
  projectId: string,
  modelName: string,
  params: {
    type: LinkType
    filter?: string
    offset?: number
    limit?: number
    sort_column?: string
    sort_order?: string
  }
): Promise<LinksResponse> {
  const queryParams = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      queryParams.set(key, String(value))
    }
  })

  return apiFetch(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/links?${queryParams.toString()}`,
    { method: "GET" }
  )
}

export interface LinkUploadMetadata {
  name: string
  description?: string
}

/** One hour, matching the TSV upload timeout for large batches. */
const LINK_UPLOAD_TIMEOUT_MS = 60 * 60 * 1000

/**
 * Uploads one or more files to `POST .../links` in a single batch request. `metadata` must be
 * index-aligned with `files` (see `link_helper.process_payload`, which reads
 * `metadata[{idx}][name|description|type]`). Uses `XMLHttpRequest` directly for real upload
 * progress, matching `uploadRecordsTsv`.
 */
export function uploadLinks(
  projectId: string,
  modelName: string,
  type: LinkType,
  files: File[],
  metadata: LinkUploadMetadata[],
  onProgress?: (percent: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const formData = new FormData()
    files.forEach((file, index) => {
      formData.append("files", file)
      formData.append(`metadata[${index}][name]`, metadata[index]?.name ?? "")
      formData.append(`metadata[${index}][description]`, metadata[index]?.description ?? "")
      formData.append(`metadata[${index}][type]`, type)
    })

    const xhr = new XMLHttpRequest()
    xhr.open("POST", resolveUrl(`/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/links`), true)
    xhr.withCredentials = true
    xhr.timeout = LINK_UPLOAD_TIMEOUT_MS

    const csrfToken = getCookie("csrf_access_token")
    if (csrfToken) {
      xhr.setRequestHeader("X-CSRF-TOKEN", csrfToken)
    }

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded * 100) / event.total))
        }
      }
    }

    xhr.onload = () => {
      let body: unknown = null
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null
      } catch {
        body = xhr.responseText
      }

      if (xhr.status === 401) {
        handleUnauthorized()
        reject(new ApiError("Session expired, please sign in again", 401))
        return
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(extractMessage(body, `Upload failed (${xhr.status})`), xhr.status))
        return
      }

      resolve(extractMessage(body, "Files uploaded"))
    }

    xhr.onerror = () => reject(new ApiError("Network error during upload", 0))
    xhr.ontimeout = () => reject(new ApiError("Upload timed out", 0))

    xhr.send(formData)
  })
}

export async function deleteLink(
  projectId: string,
  modelName: string,
  type: LinkType,
  name: string
): Promise<string> {
  const data = await apiFetch<unknown>(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/links/${encodeURIComponent(type)}/${encodeURIComponent(name)}`,
    { method: "DELETE" }
  )
  return extractMessage(data, `${name} deleted`)
}

/** Shared blob-download-and-click-trigger helper for the two link download endpoints below. */
async function downloadBlob(path: string, filename: string): Promise<void> {
  const response = await fetch(resolveUrl(path), { method: "GET", credentials: "include" })

  if (response.status === 401) {
    handleUnauthorized()
    throw new ApiError("Session expired, please sign in again", 401)
  }

  if (!response.ok) {
    let message = response.statusText || `Download failed (${response.status})`
    try {
      const body = await response.json()
      message = extractMessage(body, message)
    } catch {
      // Non-JSON error body (e.g. plain text) — fall back to statusText.
    }
    throw new ApiError(message, response.status)
  }

  const blob = await response.blob()
  const href = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = href
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(href)
}

/**
 * Downloads `GET /files/{hash}/download` (file_service.download_protocol) as `filename` — the
 * server's own attachment filename is just `{hash}.{ext}`, so callers should pass
 * `{link.name}.{link.extension}`.
 */
export async function downloadFile(hash: string, filename: string): Promise<void> {
  await downloadBlob(`/api/files/${encodeURIComponent(hash)}/download`, filename)
}

/**
 * Downloads every link of `type` for a model as a zip via
 * `GET .../models/{name}/files/{type}/download` (file_service.download_project_model_files),
 * which already names the zip `{project}_{model}_{type}_files.zip` server-side.
 */
export async function downloadLinksZip(
  projectId: string,
  modelName: string,
  type: LinkType
): Promise<void> {
  await downloadBlob(
    `/api/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(modelName)}/files/${encodeURIComponent(type)}/download`,
    `${projectId}_${modelName}_${type}_files.zip`
  )
}
