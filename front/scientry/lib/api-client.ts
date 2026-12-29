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

/** A 401: the login has run out. Opens the login page, unless typed text would be lost: a refused save, an open dialog, a new project. */
export function handleUnauthorized(method = "GET"): ApiError {
  const error = new ApiError("Your login has run out. Sign in in another tab, then try again here.", 401)
  if (typeof window === "undefined" || method !== "GET" || document.querySelector('[role="dialog"]')) return error
  const base = PUBLIC_BASE_PATH
  const pathname = window.location.pathname
  const loginPrefix = `${base}/login`
  // Strip basePath so redirect query stays app-relative (middleware / router expect that).
  const appPath =
    base && pathname.startsWith(base) ? pathname.slice(base.length) || "/" : pathname
  const redirect = encodeURIComponent(`${appPath}${window.location.search}` || "/")
  if (!pathname.startsWith(loginPrefix) && appPath !== "/projects/new") {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- runs outside React, and a full page load drops the data of the ended session
    window.location.href = `${loginPrefix}?redirect=${redirect}`
  }
  return error
}

export type ApiFetchOptions = Omit<RequestInit, "headers"> & {
  /** Forward cookies for server-side calls (middleware / RSC). */
  cookies?: string
}

/**
 * Shared fetch wrapper: credentials, CSRF, normalised ApiError, 401 redirect.
 */
export async function apiFetch<T = unknown>(
  path: string,
  { cookies, ...options }: ApiFetchOptions = {}
): Promise<T> {
  // The browser takes "." and ".." out of an address: to delete the record "." it would ask to delete all records.
  if (path.split("?")[0].split("/").some((part) => part === "." || part === "..")) {
    throw new ApiError('"." and ".." cannot be used in an address. To delete such a record, select its row and choose Delete', 400)
  }
  const headers: Record<string, string> = { "Content-Type": "application/json" }
  const csrfToken = getCookie("csrf_access_token", cookies)
  if (csrfToken) headers["X-CSRF-TOKEN"] = csrfToken
  if (cookies) headers["Cookie"] = cookies

  const response = await fetch(resolveUrl(path), { ...options, credentials: "include", headers })

  // A 401 of the login endpoint itself means wrong credentials: stay on the page and show the reason.
  if (response.status === 401 && !path.startsWith("/api/auth/login")) throw handleUnauthorized(options.method)

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null) // not every error body is JSON
    const fallback = response.status === 401 ? "Unable to sign in" : response.statusText || `Request failed (${response.status})`
    throw new ApiError(extractMessage(body, fallback), response.status)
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

/** The human-readable text of an API answer, for successes and errors alike. */
export function extractMessage(data: unknown, fallback: string): string {
  if (typeof data === "string" && data) return data
  if (data && typeof data === "object") {
    const { message, description, msg } = data as Record<string, unknown>
    for (const text of [message, description, msg]) {
      if (typeof text === "string" && text) return text
    }
  }
  return fallback
}
