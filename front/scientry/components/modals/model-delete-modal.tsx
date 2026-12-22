"use client"

import { useState, useEffect } from "react"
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

interface ModelDeleteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  projectName?: string
  modelName: string
  recordCount: number
  protocolCount: number
  imageCount: number
  dependentModels: string[]
  onConfirm: () => Promise<void>
}

export function ModelDeleteModal({
  open,
  onOpenChange,
  projectId,
  projectName,
  modelName,
  recordCount,
  protocolCount,
  imageCount,
  dependentModels,
  onConfirm,
}: ModelDeleteModalProps) {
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
            Delete model
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                You are about to permanently delete{" "}
                <span className="font-medium text-foreground">{modelName}</span> in project{" "}
                <span className="font-medium text-foreground">{projectLabel}</span>
                {projectName ? (
                  <span className="text-muted-foreground"> ({projectId})</span>
                ) : null}
                .
              </p>
              <p className="font-medium text-foreground">This will cascade-delete:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  {recordCount} record{recordCount !== 1 ? "s" : ""} in this model
                </li>
                <li>
                  {protocolCount} protocol{protocolCount !== 1 ? "s" : ""}
                </li>
                <li>
                  {imageCount} image{imageCount !== 1 ? "s" : ""}
                </li>
                {dependentModels.length > 0 && (
                  <li>
                    {dependentModels.length} dependent model
                    {dependentModels.length !== 1 ? "s" : ""} and all of their records and files:{" "}
                    <span className="font-medium text-foreground">{dependentModels.join(", ")}</span>
                  </li>
                )}
              </ul>
              <p className="text-destructive font-medium">This action cannot be undone.</p>
              <div className="space-y-2 pt-2">
                <Label htmlFor="confirm-model-name">
                  Type <span className="font-mono font-semibold">{modelName}</span> to confirm
                </Label>
                <Input
                  id="confirm-model-name"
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
              "Delete model"
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
