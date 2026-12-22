"use client"

import { useParams } from "next/navigation"
import { ErrorFallback } from "@/components/error-fallback"

export default function ModelError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const params = useParams()
  const projectId = params?.projectId as string | undefined

  return (
    <ErrorFallback
      error={error}
      reset={reset}
      description="We couldn't load this model. You can retry, or head back to the project."
      safeHref={projectId ? `/projects/${projectId}` : "/projects"}
      safeLabel="Back to Project"
    />
  )
}
