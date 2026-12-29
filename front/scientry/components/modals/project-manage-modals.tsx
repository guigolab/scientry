"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { DeleteDialog } from "@/components/modals/delete-dialog"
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

export function DeleteProjectModal({ projectId, recordCount, modelCount, ...dialog }: DeleteProjectModalProps) {
  return (
    <DeleteDialog {...dialog} title="Delete project" typeToConfirm={projectId}>
      <p>
        This permanently deletes <span className="font-medium text-foreground">{projectId}</span> with its{" "}
        {modelCount} model{modelCount !== 1 ? "s" : ""}, {recordCount} record{recordCount !== 1 ? "s" : ""}{" "}
        and every uploaded file. The audit history is kept, and this project id cannot be used again.
      </p>
    </DeleteDialog>
  )
}
