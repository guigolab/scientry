"use client"

import { DeleteDialog } from "@/components/modals/delete-dialog"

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
  projectId,
  projectName,
  modelName,
  recordCount,
  protocolCount,
  imageCount,
  dependentModels,
  ...dialog
}: ModelDeleteModalProps) {
  return (
    <DeleteDialog {...dialog} title="Delete model" typeToConfirm={modelName}>
      <p>
        You are about to permanently delete{" "}
        <span className="font-medium text-foreground">{modelName}</span> in project{" "}
        <span className="font-medium text-foreground">{projectName || projectId}</span>
        {projectName ? ` (${projectId})` : null}.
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
    </DeleteDialog>
  )
}
