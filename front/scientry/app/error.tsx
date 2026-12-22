"use client"

import { ErrorFallback } from "@/components/error-fallback"

export default function RootError({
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
      description="The application ran into a problem. You can retry, or head back to the dashboard."
      safeHref="/"
      safeLabel="Go to Dashboard"
    />
  )
}
