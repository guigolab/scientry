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

interface SelectedDeleteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  modelName: string
  count: number
  /** Models whose records reference this model's records: they are deleted with them. */
  childModelNames: string[]
  onConfirm: () => Promise<void>
}

export function SelectedDeleteModal({ open, onOpenChange, modelName, count, childModelNames, onConfirm }: SelectedDeleteModalProps) {
  const [pending, setPending] = useState(false)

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
            Delete {count} selected record{count !== 1 ? "s" : ""}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                The {count} selected <span className="font-medium text-foreground">{modelName}</span> record
                {count !== 1 ? "s" : ""} will be permanently deleted.
              </p>
              {childModelNames.length > 0 && (
                <p>
                  Records of <span className="font-medium text-foreground">{childModelNames.join(", ")}</span> that
                  belong to them are deleted too.
                </p>
              )}
              <p className="text-destructive font-medium">This action cannot be undone.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button variant="destructive" onClick={() => void handleConfirm()} disabled={pending}>
            {pending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Delete {count}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
