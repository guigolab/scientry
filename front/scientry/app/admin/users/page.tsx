import { cookies as getCookies } from "next/headers"
import { getUsers } from "@/lib/api"
import { UsersPageClient } from "@/components/admin/users-page-client"

const LIMIT = 10

/**
 * Server-fetches the first page of users (using the request's cookies) so the table has content
 * on first paint instead of a "Loading..." row. `middleware.ts` already restricts this route to
 * admin/project_manager, so no extra access check is needed here — `UsersPageClient` still does
 * its own client-side role gating for the (rare) case a session's role changes mid-visit.
 */
export default async function UsersPage() {
  const cookieStore = await getCookies()
  const cookieHeader = cookieStore.toString()

  let initialUsers: Awaited<ReturnType<typeof getUsers>>["data"] = []
  let initialTotal = 0

  try {
    const response = await getUsers({ offset: 0, limit: LIMIT }, cookieHeader)
    initialUsers = response.data
    initialTotal = response.total
  } catch {
    // Fall back to the client component's own fetch (e.g. transient network issue).
  }

  return <UsersPageClient initialUsers={initialUsers} initialTotal={initialTotal} />
}
