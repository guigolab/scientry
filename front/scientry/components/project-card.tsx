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
import type { ProjectCardData } from "@/types"
import { usePermissions } from "@/hooks/use-permissions"

interface ProjectCardProps {
  project: ProjectCardData
}

export function ProjectCard({ project }: ProjectCardProps) {
  const { canCreateProject } = usePermissions()

  const statusColors = {
    active: "bg-accent text-accent-foreground",
    completed: "bg-chart-2 text-white",
    archived: "bg-muted text-muted-foreground",
    "on-hold": "bg-destructive/20 text-destructive-foreground",
    review: "bg-purple-500/10 text-purple-600 border-purple-500/30",
  }

  // Format creation date
  // Handles MongoDB date format: { $date: "ISO string" } or plain ISO string
  const formatDate = (date: string | { $date: string } | undefined) => {
    if (!date) return null
    try {
      let dateString: string
      if (typeof date === "object" && date !== null && "$date" in date) {
        // MongoDB date format: { $date: "2025-10-31T09:24:53.033Z" }
        dateString = date.$date
      } else if (typeof date === "string") {
        // Plain ISO string
        dateString = date
      } else {
        return null
      }
      return new Date(dateString).toLocaleDateString()
    } catch {
      return null
    }
  }

  return (
    <Card className="relative h-full transition-colors hover:border-primary/50 has-[a[data-card-link]:focus-visible]:ring-2 has-[a[data-card-link]:focus-visible]:ring-ring">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <CardTitle className="text-lg">
                <Link
                  href={`/projects/${encodeURIComponent(project.id)}`}
                  data-card-link
                  className="outline-none after:absolute after:inset-0"
                >
                  {project.name}
                </Link>
              </CardTitle>
              <Badge className={statusColors[project.status]}>{project.status}</Badge>
            </div>
            <CardDescription className="text-xs text-muted-foreground">{project.id}</CardDescription>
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
                    href={`/projects/new?template=${encodeURIComponent(project.id)}`}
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
              {project.models} {project.models === 1 ? "model" : "models"}
            </span>
            <span className="text-muted-foreground/50">·</span>
            <span className="inline-flex items-center gap-1.5">
              <FileText className="size-3.5" />
              {project.records} {project.records === 1 ? "record" : "records"}
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {project.tags.map((tag) => (
              <Badge key={tag} variant="outline" className="text-xs">
                {tag}
              </Badge>
            ))}
          </div>
          <div className="pt-2 border-t border-border flex gap-2 justify-between align-center">
            {project.createdBy && (
              <div className="flex items-center gap-2 text-sm">
                <User className="size-4 text-muted-foreground" />
                <span className="text-muted-foreground">
                  {project.createdBy}
                </span>
              </div>
            )}
            {project.createdAt && (
              <div className="flex items-center gap-2 text-sm">
                <Calendar className="size-4 text-muted-foreground" />
                <span className="text-muted-foreground">
                  {formatDate(project.createdAt) || "N/A"}
                </span>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
