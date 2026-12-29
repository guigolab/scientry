"use client"

import { DeleteDialog } from "@/components/modals/delete-dialog"

interface BulkDeleteRecordsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  /** Prefer displaying the human project name when available (§22.9). */
  projectName?: string
  modelName: string
  recordCount: number
  /** Models below this one: all of their records are deleted too. */
  childModelNames: string[]
  onConfirm: () => Promise<void>
}

export function BulkDeleteRecordsModal({
  projectId,
  projectName,
  modelName,
  recordCount,
  childModelNames,
  ...dialog
}: BulkDeleteRecordsModalProps) {
  return (
    <DeleteDialog {...dialog} title="Delete all records" typeToConfirm={modelName}>
      <p>
        You are about to permanently delete all{" "}
        <span className="font-medium text-foreground">{recordCount}</span> record
        {recordCount !== 1 ? "s" : ""} in{" "}
        <span className="font-medium text-foreground">{modelName}</span> of project{" "}
        <span className="font-medium text-foreground">{projectName || projectId}</span>
        {projectName ? ` (${projectId})` : null}.
      </p>
      {childModelNames.length > 0 && (
        <p>
          Every record of <span className="font-medium text-foreground">{childModelNames.join(", ")}</span>{" "}
          (and the models below) is deleted with them.
        </p>
      )}
    </DeleteDialog>
  )
}
