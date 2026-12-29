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
}

/** Drawn as separate blocks of the menu: projects, models, data. */
const ACTION_GROUPS: { key: QuickActionKey; label: string; icon: ComponentType<{ className?: string }> }[][] = [
  [{ key: "new-project", label: "New Project", icon: FolderPlus }],
  [{ key: "new-model", label: "New Model", icon: FileText }],
  [
    { key: "new-record", label: "New Record", icon: Plus },
    { key: "import-tsv", label: "Import from TSV", icon: Upload },
    { key: "upload-images", label: "Upload Images", icon: ImageIcon },
    { key: "upload-protocol", label: "Upload Protocol", icon: FileUp },
  ],
]

export function QuickActions({ projectId, modelName, isArchived }: QuickActionsProps) {
  const router = useRouter()
  const { canCreateProject, canEditProject, canEditData } = usePermissions()

  const visibleKeys = resolveQuickActionKeys({
    canCreateProject,
    canEditProjectForScope: Boolean(projectId && canEditProject(projectId)),
    canEditDataForScope: Boolean(projectId && canEditData(projectId)),
    hasProjectScope: Boolean(projectId),
    hasModelScope: Boolean(modelName),
  })

  const groups = ACTION_GROUPS.map((group) => group.filter(({ key }) => visibleKeys.includes(key))).filter(
    (group) => group.length > 0
  )
  if (groups.length === 0) return null

  // An action whose project or model is not known here is not visible either.
  const projectPath = `/projects/${seg(projectId ?? "")}`
  const modelPath = `${projectPath}/models/${seg(modelName ?? "")}`
  const paths: Record<QuickActionKey, string> = {
    "new-project": "/projects/new",
    "new-model": `${projectPath}?action=new-model`,
    "new-record": `${modelPath}/records?action=new-record`,
    "import-tsv": `${modelPath}/records?action=import-tsv`,
    "upload-images": `${modelPath}/upload/images`,
    "upload-protocol": `${modelPath}/upload/protocols`,
  }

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
            {group.map(({ key, label, icon: Icon }) => {
              const archived = isArchived && key !== "new-project"
              const menuItem = (
                <DropdownMenuItem key={key} disabled={archived} onSelect={() => router.push(paths[key])}>
                  <Icon className="mr-2 size-4" />
                  {label}
                </DropdownMenuItem>
              )
              if (!archived) return menuItem

              return (
                <Tooltip key={key}>
                  <TooltipTrigger asChild>
                    <span className="block">{menuItem}</span>
                  </TooltipTrigger>
                  <TooltipContent side="left">{ARCHIVED_REASON}</TooltipContent>
                </Tooltip>
              )
            })}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
