"use client"

import { useEffect } from "react"
import Link from "next/link"
import { AlertTriangle, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { forgetFailedAnswers } from "@/lib/swr-config"

interface ErrorFallbackProps {
  error: Error & { digest?: string }
  reset: () => void
  /** Short, page-specific description shown under the title. */
  description?: string
  /** Where the "safe page" link should go. Defaults to the dashboard. */
  safeHref?: string
  safeLabel?: string
}

/**
 * Shared UI for every `error.tsx` boundary — logs the error for diagnostics and offers both a
 * retry (`reset`, re-renders the segment without a full page reload) and an escape hatch back to
 * a known-good route, since `reset` alone cannot help when the error is caused by bad data (e.g.
 * an unreachable backend) rather than a transient render glitch.
 */
export function ErrorFallback({
  error,
  reset,
  description = "An unexpected error occurred while loading this page.",
  safeHref = "/",
  safeLabel = "Go to Dashboard",
}: ErrorFallbackProps) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
            <AlertTriangle className="size-8 text-destructive" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Something went wrong</h2>
            <p className="text-sm text-muted-foreground">{description}</p>
            {error.message && (
              <p className="mt-2 rounded-md bg-muted px-3 py-2 text-xs font-mono text-muted-foreground break-words">
                {error.message}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button
              onClick={() => {
                forgetFailedAnswers()
                reset()
              }}
              variant="default"
            >
              <RotateCcw className="mr-2 size-4" />
              Try again
            </Button>
            <Button asChild variant="outline">
              <Link href={safeHref}>{safeLabel}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
