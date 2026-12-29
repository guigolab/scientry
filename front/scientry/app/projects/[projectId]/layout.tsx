import { safeDecode } from "@/lib/url"
import { cookies as getCookies } from "next/headers"
import { notFound } from "next/navigation"
import { getProject, getProjectSchema } from "@/lib/api"
import { ApiError } from "@/lib/api-client"
import { ProjectProvider, type ProjectDetails } from "@/contexts/project-context"
import { ArchivedProjectBanner } from "@/components/archived-project-banner"
import type { ProjectSchema, ResearchModel } from "@/types"

/**
 * Server-fetches the project + schema (the two calls every project/model page waits on) using
 * the incoming request's cookies, then hands them to `ProjectProvider` as SWR `fallbackData`.
 * The client provider still owns revalidation/mutation as before — this only removes the
 * client-side round trip that used to run after `useAuth()` resolved. `middleware.ts` already
 * gates authentication and project-membership for everything under `/projects/*`, so a 404 here
 * means the project itself doesn't exist (or was deleted) rather than an access problem.
 */
export default async function ProjectIdLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ projectId: string }>
}) {
  const projectId = safeDecode((await params).projectId)
  const cookieStore = await getCookies()
  const cookieHeader = cookieStore.toString()

  let initialProject: ProjectDetails | undefined
  let initialSchema: (ProjectSchema & { models: ResearchModel[] }) | undefined

  try {
    const [project, schema] = await Promise.all([
      getProject(projectId, cookieHeader),
      getProjectSchema(projectId, cookieHeader),
    ])
    initialProject = project
    initialSchema = schema
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound()
    }
    // Non-404 (network/5xx, or a 401 race with an expiring session) — let the client provider
    // retry via its own SWR fetch instead of failing the whole layout render.
  }

  return (
    <ProjectProvider initialProject={initialProject} initialSchema={initialSchema}>
      <ArchivedProjectBanner />
      {children}
    </ProjectProvider>
  )
}
