import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

// Backend API URL - defaults to Flask dev server
const API_PROXY_TARGET = process.env.API_PROXY_TARGET || "http://localhost:5010"

// Public routes that don't require authentication
const publicRoutes = ["/login", "/unauthorized"]

// Admin-only routes
const adminRoutes = ["/admin/audit-logs"]

// Routes that require edit access (admin or project_manager)
const editAccessRoutes = ["/admin/users", "/projects/new"]

// Exact match or sub-path of a protected route (e.g. /admin/users/anything).
function matchesRoute(pathname: string, pattern: string): boolean {
  return pathname === pattern || pathname.startsWith(`${pattern}/`)
}

/**
 * Map Vue-era URLs onto the Next route tree (Phase 11).
 * `next.config` handles `/users`, `/audit-logs`, `/project-form`; this covers
 * `/projects/:id/:modelName/...` without colliding with `/projects/:id/models/...`.
 */
function legacyVueRedirect(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl

  // Vue `.../records/edit` has no Next page: land on the records list instead of a 404.
  const editMatch = pathname.match(/^\/projects\/([^/]+)\/(?:models\/)?([^/]+)\/records\/edit\/?$/)
  if (editMatch && editMatch[1] !== "new") {
    const url = request.nextUrl.clone()
    url.pathname = `/projects/${editMatch[1]}/models/${editMatch[2]}/records`
    return NextResponse.redirect(url, 308)
  }

  const modelMatch = pathname.match(
    /^\/projects\/([^/]+)\/([^/]+)(\/.*)?$/
  )
  if (modelMatch) {
    const [, projectId, segment, rest = ""] = modelMatch
    if (projectId !== "new" && segment !== "models") {
      const url = request.nextUrl.clone()
      url.pathname = `/projects/${projectId}/models/${segment}${rest}`
      return NextResponse.redirect(url, 308)
    }
  }

  return null
}

/**
 * Build redirects from `request.nextUrl` (not `new URL(path, request.url)`) so a configured
 * `basePath` (e.g. `/lims`) is kept; the `redirect` value stays app-relative and keeps the query.
 */
function redirectTo(request: NextRequest, pathname: string, withReturn = false): NextResponse {
  const { pathname: from, search } = request.nextUrl
  const url = request.nextUrl.clone()
  url.pathname = pathname
  url.search = ""
  if (withReturn) url.searchParams.set("redirect", `${from}${search}`)
  return NextResponse.redirect(url)
}

/** GET /auth/login with one retry when the backend does not answer in time (timeout/network). */
async function fetchSession(headers: HeadersInit): Promise<Response> {
  const attempt = () =>
    fetch(`${API_PROXY_TARGET}/api/auth/login`, {
      method: "GET",
      headers,
      // Cookies are forwarded via headers; no `credentials` for server-side fetch.
      signal: AbortSignal.timeout(3000),
    })
  try {
    return await attempt()
  } catch {
    return await attempt()
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  const legacy = legacyVueRedirect(request)
  if (legacy) return legacy

  // Allow public routes
  if (publicRoutes.some((route) => pathname === route)) {
    return NextResponse.next()
  }

  // Check authentication by verifying session cookie
  const cookies = request.cookies.toString()
  const csrfToken = request.cookies.get("csrf_access_token")?.value

  const headers: Record<string, string> = { "Content-Type": "application/json" }
  if (cookies) headers["Cookie"] = cookies
  if (csrfToken) headers["X-CSRF-TOKEN"] = csrfToken

  let authResponse: Response
  try {
    authResponse = await fetchSession(headers)
  } catch (error) {
    // Backend unreachable/slow is not an auth failure: let the page load (the API still
    // enforces auth on every data call and the client AuthProvider redirects on a real 401).
    console.warn("Middleware auth check skipped (backend unreachable):", error)
    return NextResponse.next()
  }

  if (authResponse.status >= 500) {
    console.warn(`Middleware auth check skipped (backend ${authResponse.status})`)
    return NextResponse.next()
  }

  if (!authResponse.ok) {
    // 401/403/422 etc.: missing, expired or malformed session.
    return redirectTo(request, "/login", true)
  }

  const user = await authResponse.json().catch(() => null)
  if (!user) return NextResponse.next()

  // Check admin routes
  if (adminRoutes.some((route) => matchesRoute(pathname, route))) {
    if (user.role !== "admin") return redirectTo(request, "/unauthorized")
  }

  // Check edit access routes
  if (editAccessRoutes.some((route) => matchesRoute(pathname, route))) {
    if (user.role !== "admin" && user.role !== "project_manager") {
      return redirectTo(request, "/unauthorized")
    }
  }

  // Check project access for dynamic routes (skip list + create wizard).
  const projectIdMatch = pathname.match(/^\/projects\/([^/]+)/)
  if (projectIdMatch && projectIdMatch[1] !== "new") {
    // the path segment is percent-encoded; user.projects holds the plain ids
    let projectId = projectIdMatch[1]
    try {
      projectId = decodeURIComponent(projectId)
    } catch {
      // malformed escape: compare as is (no access)
    }
    if (user.role !== "admin" && !user.projects?.includes(projectId)) {
      return redirectTo(request, "/unauthorized")
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (public folder)
     */
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
