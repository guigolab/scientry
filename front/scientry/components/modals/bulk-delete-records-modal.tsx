"use client"

import { useEffect, useState } from "react"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { notify } from "@/lib/notify"

interface BulkDeleteRecordsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  /** Prefer displaying the human project name when available (§22.9). */
  projectName?: string
  modelName: string
  recordCount: number
  /** Models below this one: all of their records are deleted too. */
  childModelNames?: string[]
  onConfirm: () => Promise<void>
}

/** Level 3 (type-the-name-to-confirm) destructive confirmation for bulk delete-all, per §22.3. */
export function BulkDeleteRecordsModal({
  open,
  onOpenChange,
  projectId,
  projectName,
  modelName,
  recordCount,
  childModelNames = [],
  onConfirm,
}: BulkDeleteRecordsModalProps) {
  const [confirmText, setConfirmText] = useState("")
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (open) {
      setConfirmText("")
      setPending(false)
    }
  }, [open])

  const canConfirm = confirmText === modelName
  const projectLabel = projectName || projectId

  const handleConfirm = async () => {
    if (!canConfirm) return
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
            Delete all records
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                You are about to permanently delete all{" "}
                <span className="font-medium text-foreground">{recordCount}</span> record
                {recordCount !== 1 ? "s" : ""} in{" "}
                <span className="font-medium text-foreground">{modelName}</span> of project{" "}
                <span className="font-medium text-foreground">{projectLabel}</span>
                {projectName ? (
                  <span className="text-muted-foreground"> ({projectId})</span>
                ) : null}
                .
              </p>
              {childModelNames.length > 0 && (
                <p>
                  Every record of <span className="font-medium text-foreground">{childModelNames.join(", ")}</span>{" "}
                  (and the models below) is deleted with them.
                </p>
              )}
              <p className="text-destructive font-medium">This action cannot be undone.</p>
              <div className="space-y-2 pt-2">
                <Label htmlFor="confirm-bulk-delete">
                  Type <span className="font-mono font-semibold">{modelName}</span> to confirm
                </Label>
                <Input
                  id="confirm-bulk-delete"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={modelName}
                  disabled={pending}
                  autoComplete="off"
                />
              </div>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => void handleConfirm()}
            disabled={!canConfirm || pending}
          >
            {pending ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              "Delete all records"
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
