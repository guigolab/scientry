"use client"

import { useState } from "react"
import { Loader2, Trash2 } from "lucide-react"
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

/**
 * Level 1 (no children) / Level 2 (itemised consequence list) destructive confirmation for a
 * single record delete, per master plan §22.3.
 */
export function RecordDeleteModal({
  open,
  onOpenChange,
  recordId,
  modelName,
  relatedCount,
  childModelNames,
  onConfirm,
}: RecordDeleteModalProps) {
  const [pending, setPending] = useState(false)
  const loading = relatedCount === null
  const hasChildren = (relatedCount ?? 0) > 0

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
            <Trash2 className="size-5 text-destructive" />
            Delete record
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                You are about to permanently delete{" "}
                <span className="font-mono font-medium text-foreground">{recordId}</span> from{" "}
                <span className="font-medium text-foreground">{modelName}</span>.
              </p>
              {loading ? (
                <p className="flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin" />
                  Checking for dependent records...
                </p>
              ) : hasChildren ? (
                <p className="text-destructive font-medium">
                  {relatedCount} child record{relatedCount !== 1 ? "s" : ""} in{" "}
                  {childModelNames.join(", ")} will also be deleted.
                </p>
              ) : null}
              <p className="text-destructive font-medium">This action cannot be undone.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => void handleConfirm()}
            disabled={pending || loading}
          >
            {pending ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              "Delete record"
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
