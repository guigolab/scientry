import { cookies as getCookies } from "next/headers"
import { checkUser } from "@/lib/auth"
import { getAuditLogs, getUsers, fetchProjects } from "@/lib/api"
import { AuditLogsPageClient } from "@/components/admin/audit-logs-page-client"

const LIMIT = 10

/**
 * Server-fetches the first page of audit logs plus the filter dropdown options (using the
 * request's cookies) so the feed and filters have content on first paint. `middleware.ts`
 * already restricts this route to admins.
 */
export default async function AuditLogsPage() {
  const cookieStore = await getCookies()
  const cookieHeader = cookieStore.toString()

  const user = await checkUser(cookieHeader)

  let initialLogs: Awaited<ReturnType<typeof getAuditLogs>>["data"] = []
  let initialTotal = 0
  let initialUsers: string[] = []
  let initialProjects: string[] = []

  try {
    const [logsResponse, usersResponse, projectsResponse] = await Promise.all([
      getAuditLogs({ limit: LIMIT, offset: 0, sortOrder: "desc" }, cookieHeader),
      getUsers({ limit: 10000 }, cookieHeader),
      user
        ? fetchProjects({ limit: 10000 }, user.role, user.name, cookieHeader)
        : Promise.resolve({ data: [], total: 0 }),
    ])
    initialLogs = logsResponse.data
    initialTotal = logsResponse.total
    initialUsers = usersResponse.data.map((u) => u.name)
    initialProjects = projectsResponse.data.map((p) => p.project_id)
  } catch {
    // Fall back to the client component's own fetches (e.g. transient network issue).
  }

  return (
    <AuditLogsPageClient
      initialLogs={initialLogs}
      initialTotal={initialTotal}
      initialUsers={initialUsers}
      initialProjects={initialProjects}
    />
  )
}
