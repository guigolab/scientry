"use client"

import { Loader2 } from "lucide-react"
import { DeleteDialog } from "@/components/modals/delete-dialog"

interface RecordDeleteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  recordId: string
  modelName: string
  /** null while the related-records lookup is in flight. */
  relatedCount: number | null
  childModelNames: string[]
  onConfirm: () => Promise<void>
}

export function RecordDeleteModal({
  recordId,
  modelName,
  relatedCount,
  childModelNames,
  ...dialog
}: RecordDeleteModalProps) {
  return (
    <DeleteDialog {...dialog} title="Delete record" disabled={relatedCount === null}>
      <p>
        You are about to permanently delete{" "}
        <span className="font-mono font-medium text-foreground">{recordId}</span> from{" "}
        <span className="font-medium text-foreground">{modelName}</span>.
      </p>
      {relatedCount === null ? (
        <p className="flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" />
          Checking for dependent records...
        </p>
      ) : relatedCount > 0 ? (
        <p className="text-destructive font-medium">
          {relatedCount} child record{relatedCount !== 1 ? "s" : ""} in{" "}
          {childModelNames.join(", ")} will also be deleted.
        </p>
      ) : null}
    </DeleteDialog>
  )
}
