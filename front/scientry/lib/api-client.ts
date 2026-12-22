import { getCookie } from "./cookies"

/**
 * Backend base URL for calls made from the server (Server Components, layouts) — mirrors
 * `middleware.ts` and `next.config.ts`'s rewrite target. Client-side calls stay relative
 * (`/api/...`, rewritten by Next's dev/prod proxy) since `window` has an implicit origin;
 * `fetch()` in Node has none, so server-side calls need an absolute URL to the backend.
 *
 * When `BASE_PATH=/lims`, browser calls must hit `/lims/api/...` (rewrite source is
 * basePath-prefixed). Vue used `BASE_URL + 'api'`; raw `fetch('/api')` does not.
 */
const API_PROXY_TARGET = process.env.API_PROXY_TARGET || "http://localhost:5010"
const PUBLIC_BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || ""

export function resolveUrl(path: string): string {
  if (typeof window !== "undefined") {
    if (path.startsWith("/api")) {
      return `${PUBLIC_BASE_PATH}${path}`
    }
    return path
  }
  return path.startsWith("/api") ? `${API_PROXY_TARGET}${path}` : path
}

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

function buildHeaders(extra?: HeadersInit, cookies?: string): HeadersInit {
  const csrfToken = getCookie("csrf_access_token", cookies)
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  }

  if (csrfToken) {
    headers["X-CSRF-TOKEN"] = csrfToken
  }

  if (cookies) {
    headers["Cookie"] = cookies
  }

  if (extra) {
    const extraObj =
      extra instanceof Headers
        ? Object.fromEntries(extra.entries())
        : Array.isArray(extra)
          ? Object.fromEntries(extra)
          : (extra as Record<string, string>)
    Object.assign(headers, extraObj)
  }

  return headers
}

function resolveErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>
    if (typeof record.message === "string" && record.message) return record.message
    if (typeof record.description === "string" && record.description) return record.description
    if (typeof record.msg === "string" && record.msg) return record.msg
  }
  return fallback
}

export function handleUnauthorized(): void {
  if (typeof window === "undefined") return
  const base = PUBLIC_BASE_PATH
  const pathname = window.location.pathname
  const loginPrefix = `${base}/login`
  // Strip basePath so redirect query stays app-relative (middleware / router expect that).
  const appPath =
    base && pathname.startsWith(base) ? pathname.slice(base.length) || "/" : pathname
  const redirect = encodeURIComponent(`${appPath}${window.location.search}` || "/")
  if (!pathname.startsWith(loginPrefix)) {
    window.location.href = `${loginPrefix}?redirect=${redirect}`
  }
}

export type ApiFetchOptions = RequestInit & {
  /** Forward cookies for server-side calls (middleware / RSC). */
  cookies?: string
  /** Skip JSON Content-Type (e.g. FormData uploads). */
  skipJsonContentType?: boolean
}

/**
 * Shared fetch wrapper: credentials, CSRF, normalised ApiError, 401 redirect.
 */
export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { cookies, skipJsonContentType, headers: extraHeaders, ...rest } = options

  const headers = buildHeaders(extraHeaders, cookies) as Record<string, string>
  if (skipJsonContentType) {
    delete headers["Content-Type"]
  }

  const response = await fetch(resolveUrl(path), {
    ...rest,
    credentials: "include",
    headers,
  })

  if (response.status === 401) {
    // Do not redirect away from the login endpoint itself (failed credentials).
    const isAuthLogin = path.startsWith("/api/auth/login")
    if (!isAuthLogin) {
      handleUnauthorized()
    }
    const body = await response
      .clone()
      .json()
      .catch(() => null)
    const message = isAuthLogin
      ? resolveErrorMessage(body, "Unable to sign in")
      : "Session expired, please sign in again"
    throw new ApiError(message, 401)
  }

  if (!response.ok) {
    let body: unknown = null
    try {
      body = await response.json()
    } catch {
      // ignore non-JSON error bodies
    }
    const message = resolveErrorMessage(
      body,
      response.statusText || `Request failed (${response.status})`
    )
    throw new ApiError(message, response.status)
  }

  // Empty / null bodies (e.g. some 201 responses)
  const text = await response.text()
  if (!text) {
    return undefined as T
  }

  try {
    return JSON.parse(text) as T
  } catch {
    return text as T
  }
}

/** Extract a human-readable success message from API response payloads. */
export function extractMessage(data: unknown, fallback: string): string {
  if (typeof data === "string" && data) return data
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>
    if (typeof record.message === "string" && record.message) return record.message
    if (typeof record.description === "string" && record.description) return record.description
  }
  return fallback
}
