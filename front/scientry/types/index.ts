/** Shared domain types — mirror server/db/enums.py and MongoEngine models. */

export type UserRole = "admin" | "project_manager" | "data_manager" | "researcher"

export type Action =
  | "create"
  | "update"
  | "delete"
  | "archive"
  | "unarchive"
  | "clone"
  | "upload"
  | "download"

export type DocumentType = "project" | "model" | "record" | "file_link" | "user"

export type LinkType = "images" | "protocols" | "analysis"

export interface User {
  name: string
  role: UserRole
  projects: string[]
  password?: string
}

export interface ResearchFilter {
  description?: string
  type: "text" | "date" | "number" | "select"
  multi?: boolean
  choices?: string[]
  regex?: string
  key: string
  required: boolean
  value?: string
  /** Form only: the TSV column this attribute was made from. */
  tsvKey?: string
  /** Form only: the key under which the server has this attribute. Not set for a new one. */
  storedKey?: string
}

export interface ResearchModel {
  name: string
  description: string
  reference_model?: string
  inherit_reference_id?: boolean
  fields: ResearchFilter[]
  id_format: string[]
  /** Only sent with an update: old key -> new key of renamed attributes, so that the server moves their stored values. */
  renamed_fields?: Record<string, string>
}

/** Edit/create mode for the model form sidebar (mirrors Vue ModelFormMode). */
export type ModelFormMode =
  | "standalone-create"
  | "standalone-edit-controlled"
  | "standalone-edit-override"

export interface ProjectSchema {
  project_id: string
  name: string
  version: string
  description?: string
  models: ResearchModel[]
  archived?: boolean
  created?: { $date: number | string } | string
  created_by?: string
  /** Only present when the list was requested with `counts: true`. */
  model_count?: number
  record_count?: number
}

export interface ResearchRecord {
  item_id: string
  reference_id?: string
  created?: { $date: number | string }
  [key: string]: any
}

export interface FileModelLink {
  name: string
  description?: string
  hash: string
  created?: { $date: Date | string }
  created_by?: string
  extension: string
  type?: LinkType
}

export interface AuditLog {
  id: string
  user: string
  action: Action | string
  document_type: DocumentType | string
  document_id: string
  /** Not set for changes to a user. */
  project_id?: string
  timestamp: { $date: string } | string
  previous_object?: Record<string, unknown>
  new_object?: Record<string, unknown>
  changes?: Record<string, unknown>
  metadata?: Record<string, unknown>
}

export interface ProjectsResponse {
  data: ProjectSchema[]
  total: number
}

export interface ModelResponse {
  total: number
  data: Array<{
    project_id: string
    name: string
    description?: string
    fields: ResearchFilter[]
    reference_model?: string
    id_format: string[]
    created?: { $date: number | string }
    created_by?: string
  }>
}

export interface AuditLogsResponse {
  data: AuditLog[]
  total: number
}

export interface UsersResponse {
  data: User[]
  total: number
}

export interface RecordsResponse {
  data: ResearchRecord[]
  total: number
}

export interface LinksResponse {
  data: FileModelLink[]
  total: number
}
