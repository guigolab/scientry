"use client"

import { ErrorFallback } from "@/components/error-fallback"

export default function ProjectsError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <ErrorFallback
      error={error}
      reset={reset}
      description="We couldn't load the projects list. You can retry, or head back to the dashboard."
      safeHref="/"
      safeLabel="Go to Dashboard"
    />
  )
}
