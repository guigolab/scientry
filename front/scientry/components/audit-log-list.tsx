"use client"

import Link from "next/link"
import { Activity, ExternalLink } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { getActionBadgeVariant, formatAuditTimestamp, getAuditLogHref } from "@/lib/audit"
import type { AuditLog } from "@/types"

interface AuditLogListProps {
  logs: AuditLog[]
  /** Hide the project badge when the list is already scoped to a single project. */
  showProject?: boolean
  onShowChanges: (log: AuditLog) => void
}

export function AuditLogList({ logs, showProject = true, onShowChanges }: AuditLogListProps) {
  return (
    <div className="space-y-3">
      {logs.map((log, index) => {
        const timestampStr =
          typeof log.timestamp === "object" && log.timestamp !== null && "$date" in log.timestamp
            ? log.timestamp.$date
            : typeof log.timestamp === "string"
              ? log.timestamp
              : String(index)
        const uniqueKey =
          log.id || `${log.user}-${log.project_id}-${log.document_type}-${log.document_id}-${timestampStr}-${index}`
        const href = getAuditLogHref(log)

        return (
          <Card key={uniqueKey} className="transition-all hover:shadow-md">
            <CardContent className="p-4">
              <div className="flex items-start gap-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Activity className="size-5 text-primary" />
                </div>
                <div className="flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <Badge variant={getActionBadgeVariant(log.action)}>{log.action}</Badge>
                        <span className="font-medium">{log.user}</span>
                        <span className="text-sm text-muted-foreground">•</span>
                        <Badge variant="outline">{log.document_type}</Badge>
                        {href ? (
                          <Link
                            href={href}
                            className="font-mono text-xs text-primary hover:underline inline-flex items-center gap-1"
                          >
                            {log.document_id}
                            <ExternalLink className="size-3" />
                          </Link>
                        ) : (
                          <span className="font-mono text-xs text-muted-foreground">{log.document_id}</span>
                        )}
                        {showProject && (
                          <>
                            <span className="text-sm text-muted-foreground">•</span>
                            <Badge variant="secondary">{log.project_id}</Badge>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground mt-2">
                        <span>{formatAuditTimestamp(log.timestamp)}</span>
                      </div>
                    </div>
                    {(log.previous_object || log.new_object) && (
                      <Button variant="outline" size="sm" onClick={() => onShowChanges(log)}>
                        View Changes
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
