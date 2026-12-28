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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { notify } from "@/lib/notify"

interface EditProjectModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectName: string
  description: string
  onSave: (description: string) => Promise<void>
}

/** Name and version are part of the project id, so only the description can be edited. */
export function EditProjectModal({ open, onOpenChange, projectName, description, onSave }: EditProjectModalProps) {
  const [value, setValue] = useState(description)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (open) setValue(description)
  }, [open, description])

  const handleSave = async () => {
    try {
      setPending(true)
      await onSave(value.trim())
      onOpenChange(false)
    } catch (error) {
      notify.error(error)
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit project description</DialogTitle>
          <DialogDescription>
            {projectName}: the name and version cannot change because they make up the project id.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="project-description">Description</Label>
          <Textarea
            id="project-description"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            rows={5}
            disabled={pending}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={() => void handleSave()} disabled={pending || value.trim() === description.trim()}>
            {pending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface DeleteProjectModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  recordCount: number
  modelCount: number
  onConfirm: () => Promise<void>
}

/** Type-the-id confirmation: deleting a project removes its models, records and files for good. */
export function DeleteProjectModal({
  open,
  onOpenChange,
  projectId,
  recordCount,
  modelCount,
  onConfirm,
}: DeleteProjectModalProps) {
  const [confirmText, setConfirmText] = useState("")
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (open) {
      setConfirmText("")
      setPending(false)
    }
  }, [open])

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
            Delete project
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                This permanently deletes <span className="font-medium text-foreground">{projectId}</span> with its{" "}
                {modelCount} model{modelCount !== 1 ? "s" : ""}, {recordCount} record{recordCount !== 1 ? "s" : ""}{" "}
                and every uploaded file. The audit history is kept, and this project id cannot be used again.
              </p>
              <p className="text-destructive font-medium">This action cannot be undone.</p>
              <div className="space-y-2 pt-2">
                <Label htmlFor="confirm-delete-project">
                  Type <span className="font-mono font-semibold">{projectId}</span> to confirm
                </Label>
                <Input
                  id="confirm-delete-project"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={projectId}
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
            disabled={confirmText !== projectId || pending}
          >
            {pending ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              "Delete project"
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
