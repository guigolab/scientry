"use client"

import { useState } from "react"
import { Loader2, Archive, ArchiveRestore } from "lucide-react"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { notify } from "@/lib/notify"

interface ArchiveProjectModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  projectName?: string
  /** Current archived state — true means confirm will unarchive. */
  archived: boolean
  onConfirm: () => Promise<void>
}

export function ArchiveProjectModal({
  open,
  onOpenChange,
  projectId,
  projectName,
  archived,
  onConfirm,
}: ArchiveProjectModalProps) {
  const [pending, setPending] = useState(false)

  const isArchiving = !archived
  const projectLabel = projectName || projectId

  const handleConfirm = async () => {
    try {
      setPending(true)
      await onConfirm()
      onOpenChange(false)
    } catch (error) {
      notify.error(error)
    } finally {
      setPending(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            {isArchiving ? (
              <>
                <Archive className="size-5" />
                Archive project
              </>
            ) : (
              <>
                <ArchiveRestore className="size-5" />
                Unarchive project
              </>
            )}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                Project:{" "}
                <span className="font-medium text-foreground">{projectLabel}</span>
                {projectName ? (
                  <span className="text-muted-foreground"> ({projectId})</span>
                ) : null}
              </p>
              {isArchiving ? (
                <ul className="list-disc space-y-1 pl-5">
                  <li>The project becomes read-only</li>
                  <li>No new models, records, or files can be added</li>
                  <li>Existing data is retained</li>
                  <li>The project can be unarchived at any time</li>
                </ul>
              ) : (
                <p>This project will become writable again for permitted roles.</p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            onClick={() => void handleConfirm()}
            disabled={pending}
          >
            {pending ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                {isArchiving ? "Archiving..." : "Unarchiving..."}
              </>
            ) : isArchiving ? (
              "Archive project"
            ) : (
              "Unarchive project"
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
