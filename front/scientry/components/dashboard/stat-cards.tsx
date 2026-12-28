"use client"

import Link from "next/link"
import useSWR from "swr"
import { globalLookupFetcher, globalLookupKey } from "@/lib/swr-config"

/**
 * Top-line counts as one sentence under the dashboard title — a single `GET /api/lookup` call,
 * streamed in its own `<Suspense>` boundary in `app/page.tsx`.
 */
export function StatsLine() {
  const { data: lookup } = useSWR(globalLookupKey(), globalLookupFetcher, { suspense: true })
  return (
    <p className="text-sm text-muted-foreground">
      <Link href="/projects" className="underline-offset-4 hover:text-foreground hover:underline">
        <span className="font-mono text-xs text-foreground">{lookup.projects.toLocaleString()}</span> projects
      </Link>{" "}
      · <span className="font-mono text-xs text-foreground">{lookup.models.toLocaleString()}</span> models ·{" "}
      <span className="font-mono text-xs text-foreground">{lookup.records.toLocaleString()}</span> records you can see
    </p>
  )
}

export function StatsLineSkeleton() {
  return <div className="h-5 w-72 animate-pulse rounded bg-muted" />
}
