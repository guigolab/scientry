"use client"

import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { User, Calendar, Copy, Database, FileText } from "lucide-react"
import type { ProjectSchema } from "@/types"
import { usePermissions } from "@/hooks/use-permissions"

interface ProjectCardProps {
  project: ProjectSchema
}

export function ProjectCard({ project }: ProjectCardProps) {
  const { canCreateProject } = usePermissions()

  const models = project.model_count ?? 0
  const records = project.record_count ?? 0
  const created = typeof project.created === "string" ? project.created : project.created?.$date

  return (
    <Card className="relative h-full transition-colors hover:border-primary/50 has-[a[data-card-link]:focus-visible]:ring-2 has-[a[data-card-link]:focus-visible]:ring-ring">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <CardTitle className="text-lg">
                <Link
                  href={`/projects/${encodeURIComponent(project.project_id)}`}
                  data-card-link
                  className="outline-none after:absolute after:inset-0"
                >
                  {project.name}
                </Link>
              </CardTitle>
              {project.archived ? (
                <Badge className="bg-muted text-muted-foreground">archived</Badge>
              ) : (
                <Badge className="bg-accent text-accent-foreground">active</Badge>
              )}
            </div>
            <CardDescription className="text-xs text-muted-foreground">{project.project_id}</CardDescription>
          </div>
          {canCreateProject && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  asChild
                  variant="ghost"
                  size="icon"
                  className="relative z-10 size-8 shrink-0"
                >
                  <Link
                    href={`/projects/new?template=${encodeURIComponent(project.project_id)}`}
                    aria-label="Use as template"
                  >
                    <Copy className="size-4" />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Use as template</TooltipContent>
            </Tooltip>
          )}
        </div>
        <CardDescription className="mt-2 leading-relaxed">{project.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Database className="size-3.5" />
              {models} {models === 1 ? "model" : "models"}
            </span>
            <span className="text-muted-foreground/50">·</span>
            <span className="inline-flex items-center gap-1.5">
              <FileText className="size-3.5" />
              {records} {records === 1 ? "record" : "records"}
            </span>
          </div>
          <div className="flex">
            <Badge variant="outline" className="text-xs">
              v{project.version}
            </Badge>
          </div>
          <div className="pt-2 border-t border-border flex gap-2 justify-between align-center">
            {project.created_by && (
              <div className="flex items-center gap-2 text-sm">
                <User className="size-4 text-muted-foreground" />
                <span className="text-muted-foreground">
                  {project.created_by}
                </span>
              </div>
            )}
            {created && (
              <div className="flex items-center gap-2 text-sm">
                <Calendar className="size-4 text-muted-foreground" />
                <span className="text-muted-foreground">
                  {new Date(created).toLocaleDateString()}
                </span>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
