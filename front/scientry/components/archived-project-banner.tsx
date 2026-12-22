"use client"

import { Archive } from "lucide-react"
import { useProject } from "@/contexts/project-context"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

export function ArchivedProjectBanner() {
  const { isArchived } = useProject()

  if (!isArchived) return null

  return (
    <div className="border-b border-border bg-muted/40 px-4 py-3 lg:px-6">
      <Alert className="border-amber-500/40 bg-amber-500/10 text-foreground">
        <Archive className="size-4" />
        <AlertTitle>Project is archived</AlertTitle>
        <AlertDescription>
          This project is read-only. Writing records, models, and files is disabled until it is
          unarchived.
        </AlertDescription>
      </Alert>
    </div>
  )
}
