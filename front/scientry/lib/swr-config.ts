/**
 * SWR configuration and key helpers.
 *
 * Mutation → cache invalidation convention:
 * After any create/update/delete that affects a resource, call mutate() with the
 * matching key so dependent views refresh. Examples:
 *   mutate(projectSchemaKey(projectId))
 *   mutate((key) => Array.isArray(key) && key[0] === "project-schema")
 *
 * Prefer shared key factories below so call sites stay consistent.
 */

import { mutate } from "swr"
import {
  fetchProjects,
  getAuditLogs,
  getModelStats,
  getProject,
  getProjectAuditLogs,
  getProjectSchema,
  getUsers,
  globalLookup,
  lookupProject,
} from "./api"
import { ApiError } from "./api-client"
import { notify } from "./notify"
import type { AuditLog, ProjectSchema, ResearchModel, UsersResponse } from "@/types"

/** Drop every cached response (no refetch) so the next user/session never sees the previous one's data. */
export const clearSwrCache = () => mutate(() => true, undefined, { revalidate: false })

/** Keep the cached data and drop the cached errors: in suspense mode a stored error is thrown again without a new request. */
export const forgetFailedAnswers = () => mutate(() => true, (data: unknown) => data, { revalidate: false })

export const projectSchemaKey = (projectId: string) =>
  ["project-schema", projectId] as const

export const projectKey = (projectId: string) => ["project", projectId] as const

export async function projectSchemaFetcher([, projectId]: readonly [
  "project-schema",
  string,
]): Promise<ProjectSchema & { models: ResearchModel[] }> {
  return getProjectSchema(projectId)
}

export async function projectFetcher([, projectId]: readonly [
  "project",
  string,
]): Promise<{
  project_id: string
  name: string
  version: string
  description?: string
  archived: boolean
}> {
  return getProject(projectId)
}

/**
 * Model-level counts (records/protocols/images/analysis) via `GET .../models/{name}/lookup`.
 * Call `mutate(modelStatsKey(projectId, modelName))` after link upload/delete so subscribers
 * (e.g. the model layout's nav tab badges) refresh without a full page reload.
 */
export const modelStatsKey = (projectId: string, modelName: string) =>
  ["model-stats", projectId, modelName] as const

export async function modelStatsFetcher([, projectId, modelName]: readonly [
  "model-stats",
  string,
  string,
]): Promise<{ protocols: number; images: number; records?: number; analysis?: number }> {
  return getModelStats(projectId, modelName)
}

/**
 * Per-model record counts for a whole project via `GET .../projects/{id}/lookup`. Shared by the
 * model layout's nav badge and the model-detail page (both scoped to the same project) so
 * navigating between a model's Details/Records/Protocols/Images tabs reuses one cached response
 * instead of re-fetching on every mount. Call `mutate(projectLookupKey(projectId))` after any
 * record create/delete/import so counts stay accurate.
 */
export const projectLookupKey = (projectId: string) => ["project-lookup", projectId] as const

export async function projectLookupFetcher([, projectId]: readonly [
  "project-lookup",
  string,
]): Promise<Record<string, number>> {
  return lookupProject(projectId)
}

// ---------------------------------------------------------------------------
// Dashboard widgets (`app/page.tsx`) — each key backs one independently-streamed Suspense
// boundary (see `components/dashboard/*`), so one slow/failing widget never blocks the others.
// ---------------------------------------------------------------------------

/** Global, unscoped counts (`GET /api/lookup`) — the dashboard's stat cards. */
export const globalLookupKey = () => ["global-lookup"] as const

export const globalLookupFetcher = () => globalLookup()

/**
 * Role-based project list (first page, active only) — shared by the "My Projects" grid and the
 * researcher "Recent Activity" widget so both reuse one request instead of two.
 */
export const dashboardProjectsKey = (role: string, name: string) =>
  ["dashboard-projects", role, name] as const

export async function dashboardProjectsFetcher([, role, name]: readonly [
  "dashboard-projects",
  string,
  string,
]) {
  return fetchProjects({ offset: 0, limit: 10, archived: false }, role, name)
}

/** Most recent global audit log entries — the admin "Recent Audit Logs" widget. */
export const recentAuditLogsKey = () => ["recent-audit-logs"] as const

export async function recentAuditLogsFetcher(): Promise<AuditLog[]> {
  const response = await getAuditLogs({ limit: 5, offset: 0, sortOrder: "desc" })
  return response.data
}

/** First page of users — the admin/PM "Users" widget. */
export const dashboardUsersKey = () => ["dashboard-users"] as const

export async function dashboardUsersFetcher(): Promise<UsersResponse> {
  return getUsers({ limit: 10, offset: 0 })
}

/**
 * Flattened, most-recent-first audit log entries across a researcher's own projects — the
 * researcher "Recent Activity" widget. Keyed by the (comma-joined) project id list so it
 * naturally re-fetches if that list changes.
 */
export const recentActivityKey = (projectIds: string[]) =>
  ["recent-activity", projectIds.join(",")] as const

export async function recentActivityFetcher([, projectIdsCsv]: readonly [
  "recent-activity",
  string,
]): Promise<AuditLog[]> {
  const projectIds = projectIdsCsv ? projectIdsCsv.split(",") : []
  if (projectIds.length === 0) return []
  const results = await Promise.all(
    projectIds.map((projectId) =>
      // Project-scoped endpoint (member access); the global /audit-logs is admin-only.
      getProjectAuditLogs(projectId, { limit: 5, offset: 0, sortOrder: "desc" }).catch(() => ({
        data: [] as AuditLog[],
        total: 0,
      }))
    )
  )
  // Each project's page is newest-first; merge so the 5 shown are the newest overall.
  return results
    .flatMap((r) => r.data)
    .sort((a, b) => logTime(b) - logTime(a))
    .slice(0, 5)
}

function logTime(log: AuditLog): number {
  const t = log.timestamp
  const raw = typeof t === "object" && t !== null ? t.$date : t
  const n = Number(raw)
  return Number.isFinite(n) ? n : new Date(raw as string).getTime() || 0
}

export const swrConfig = {
  revalidateOnFocus: false,
  shouldRetryOnError: false,
  // a 404 has its own page
  onError: (error: unknown) => {
    if (!(error instanceof ApiError && error.status === 404)) notify.error(error)
  },
}
