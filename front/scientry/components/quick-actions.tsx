"use client"

import { seg } from "@/lib/url"
import { Fragment, type ComponentType } from "react"
import { useRouter } from "next/navigation"
import { Plus, Upload, FileText, FolderPlus, Image as ImageIcon, FileUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { usePermissions } from "@/hooks/use-permissions"
import {
  resolveQuickActionKeys,
  type QuickActionKey,
} from "@/lib/quick-actions"

const ARCHIVED_REASON = "This project is archived and read-only"

interface QuickActionsProps {
  /** Present when rendered inside a project's scope (project page, model layout). */
  projectId?: string
  /** Present only when rendered inside a specific model's scope (model layout). */
  modelName?: string
  isArchived?: boolean
  /** Reuse the host page's own model-creation handler when it already has one (avoids a round-trip navigation). */
  onNewModel?: () => void
}

interface QuickAction {
  key: QuickActionKey
  label: string
  icon: ComponentType<{ className?: string }>
  onSelect: () => void
  disabledReason?: string | null
}

const ACTION_META: Record<
  QuickActionKey,
  { label: string; icon: ComponentType<{ className?: string }> }
> = {
  "new-project": { label: "New Project", icon: FolderPlus },
  "new-model": { label: "New Model", icon: FileText },
  "new-record": { label: "New Record", icon: Plus },
  "import-tsv": { label: "Import from TSV", icon: Upload },
  "upload-images": { label: "Upload Images", icon: ImageIcon },
  "upload-protocol": { label: "Upload Protocol", icon: FileUp },
}

export function QuickActions({ projectId, modelName, isArchived, onNewModel }: QuickActionsProps) {
  const router = useRouter()
  const { canCreateProject, canEditProject, canEditData } = usePermissions()

  const visibleKeys = resolveQuickActionKeys({
    canCreateProject,
    canEditProjectForScope: Boolean(projectId && canEditProject(projectId)),
    canEditDataForScope: Boolean(projectId && canEditData(projectId)),
    hasProjectScope: Boolean(projectId),
    hasModelScope: Boolean(modelName),
  })

  if (visibleKeys.length === 0) {
    return null
  }

  const buildAction = (key: QuickActionKey): QuickAction => {
    const meta = ACTION_META[key]
    const recordsHref =
      projectId && modelName
        ? `/projects/${seg(projectId)}/models/${seg(modelName)}/records`
        : ""

    const onSelect = () => {
      switch (key) {
        case "new-project":
          router.push("/projects/new")
          return
        case "new-model":
          if (onNewModel) {
            onNewModel()
          } else if (projectId) {
            router.push(`/projects/${seg(projectId)}?action=new-model`)
          }
          return
        case "new-record":
          router.push(`${recordsHref}?action=new-record`)
          return
        case "import-tsv":
          router.push(`${recordsHref}?action=import-tsv`)
          return
        case "upload-images":
          if (projectId && modelName) {
            router.push(`/projects/${seg(projectId)}/models/${seg(modelName)}/upload/images`)
          }
          return
        case "upload-protocol":
          if (projectId && modelName) {
            router.push(
              `/projects/${seg(projectId)}/models/${seg(modelName)}/upload/protocols`
            )
          }
          return
      }
    }

    const archivedDisabled =
      key !== "new-project" && isArchived ? ARCHIVED_REASON : null

    return {
      key,
      label: meta.label,
      icon: meta.icon,
      onSelect,
      disabledReason: archivedDisabled,
    }
  }

  const projectGroup = visibleKeys
    .filter((k) => k === "new-project")
    .map(buildAction)
  const modelGroup = visibleKeys.filter((k) => k === "new-model").map(buildAction)
  const dataGroup = visibleKeys
    .filter(
      (k) =>
        k === "new-record" ||
        k === "import-tsv" ||
        k === "upload-images" ||
        k === "upload-protocol"
    )
    .map(buildAction)

  const groups = [projectGroup, modelGroup, dataGroup].filter((group) => group.length > 0)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="gap-2">
          <Plus className="size-4" />
          New
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {groups.map((group, groupIndex) => (
          <Fragment key={groupIndex}>
            {groupIndex > 0 && <DropdownMenuSeparator />}
            {group.map((item) => {
              const Icon = item.icon
              const menuItem = (
                <DropdownMenuItem
                  disabled={Boolean(item.disabledReason)}
                  onSelect={(event) => {
                    if (item.disabledReason) {
                      event.preventDefault()
                      return
                    }
                    item.onSelect()
                  }}
                >
                  <Icon className="mr-2 size-4" />
                  {item.label}
                </DropdownMenuItem>
              )

              if (!item.disabledReason) {
                return <div key={item.key}>{menuItem}</div>
              }

              return (
                <Tooltip key={item.key}>
                  <TooltipTrigger asChild>
                    <span className="block">{menuItem}</span>
                  </TooltipTrigger>
                  <TooltipContent side="left">{item.disabledReason}</TooltipContent>
                </Tooltip>
              )
            })}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
