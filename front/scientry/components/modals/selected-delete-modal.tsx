"use client"

import { DeleteDialog } from "@/components/modals/delete-dialog"

interface SelectedDeleteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  modelName: string
  count: number
  /** Models whose records reference this model's records: they are deleted with them. */
  childModelNames: string[]
  onConfirm: () => Promise<void>
}

export function SelectedDeleteModal({ modelName, count, childModelNames, ...dialog }: SelectedDeleteModalProps) {
  return (
    <DeleteDialog
      {...dialog}
      title={`Delete ${count} selected record${count !== 1 ? "s" : ""}`}
      confirmLabel={`Delete ${count}`}
    >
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
    </DeleteDialog>
  )
}
