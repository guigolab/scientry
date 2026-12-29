import type { NextConfig } from "next"

/**
 * Production CRG deploy historically served Vue under `BASE_PATH=/lims`
 * (`client/subpath.template` + Traefik `PathPrefix(/lims)`).
 *
 * Set `BASE_PATH=/lims` when building/running the Next image for that host.
 * Leave unset (or empty) for local `next dev` at `/`.
 *
 * See `plans/P11-cutover.md` § Deployment.
 */
function resolveBasePath(): string | undefined {
  const raw = process.env.BASE_PATH?.trim()
  if (!raw || raw === "/") return undefined
  return raw.startsWith("/") ? raw : `/${raw}`
}

const basePath = resolveBasePath()

// Mirror Vite/nginx API proxy so `/api` keeps cookies + avoids CORS.
// Uses API_PROXY_TARGET when provided, otherwise defaults to the Flask dev server.
const API_PROXY_TARGET = process.env.API_PROXY_TARGET ?? "http://localhost:5010"

const nextConfig: NextConfig = {
  ...(basePath ? { basePath } : {}),
  // Inlined for browser fetch() — Next does not auto-prefix raw `/api` calls with basePath.
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath ?? "",
  },
  // Default proxy timeout is 30 s; long TSV imports / zip downloads need more (old nginx: 3600 s).
  // Alternative: route /api straight to Flask in production nginx and skip this rewrite.
  experimental: {
    proxyTimeout: 3_600_000,
    // shortcut: Next cuts a proxied upload off at 10 MB by default, and keeps it in memory up to this size. Fine for
    // development (production sends /lims/api straight to Flask), route /api around Next where memory matters.
    proxyClientMaxBodySize: "1gb",
  },
  // Smaller production images (see front/scientry/Dockerfile).
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  async redirects() {
    return [
      {
        source: "/users",
        destination: "/admin/users",
        permanent: true,
      },
      {
        source: "/users/:path*",
        destination: "/admin/users/:path*",
        permanent: true,
      },
      {
        source: "/audit-logs",
        destination: "/admin/audit-logs",
        permanent: true,
      },
      {
        source: "/audit-logs/:path*",
        destination: "/admin/audit-logs/:path*",
        permanent: true,
      },
      {
        source: "/project-form",
        destination: "/projects/new",
        permanent: true,
      },
      // Vue `/projects/:id/:model` → Next `/projects/:id/models/:model`.
      // Exclude the Next segment `models` and the create route `new` via middleware
      // (see middleware.ts) — config redirects alone cannot express "not models".
    ]
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${API_PROXY_TARGET}/api/:path*`,
      },
    ]
  },
}

export default nextConfig
