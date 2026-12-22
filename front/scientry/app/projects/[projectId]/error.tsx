"use client"

import { ErrorFallback } from "@/components/error-fallback"

export default function ProjectError({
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
      description="We couldn't load this project. You can retry, or head back to your projects."
      safeHref="/projects"
      safeLabel="Back to Projects"
    />
  )
}
