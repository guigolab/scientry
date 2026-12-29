"use client"

import { useState } from "react"
import Link from "next/link"
import { Activity, ExternalLink } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { AuditDiff } from "@/components/audit-diff"
import { getActionBadgeVariant, formatAuditTimestamp, getAuditLogHref } from "@/lib/audit"
import type { AuditLog } from "@/types"

interface AuditLogListProps {
  logs: AuditLog[]
  /** Hide the project badge when the list is already scoped to a single project. */
  showProject?: boolean
}

export function AuditLogList({ logs, showProject = true }: AuditLogListProps) {
  const [changesOpen, setChangesOpen] = useState(false)
  const [selected, setSelected] = useState<AuditLog>()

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
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <Badge variant={getActionBadgeVariant(log.action)}>{log.action}</Badge>
                        <span className="font-medium">{log.user}</span>
                        <span className="text-sm text-muted-foreground">•</span>
                        <Badge variant="outline">{log.document_type}</Badge>
                        {href ? (
                          <Link
                            href={href}
                            className="break-all font-mono text-xs text-primary hover:underline inline-flex items-center gap-1"
                          >
                            {log.document_id}
                            <ExternalLink className="size-3" />
                          </Link>
                        ) : (
                          <span className="break-all font-mono text-xs text-muted-foreground">{log.document_id}</span>
                        )}
                        {showProject && log.project_id && (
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
                    {(log.previous_object || log.new_object || log.changes) && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelected(log)
                          setChangesOpen(true)
                        }}
                      >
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

      <Sheet open={changesOpen} onOpenChange={setChangesOpen}>
        <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Changes</SheetTitle>
            <SheetDescription>View the differences between previous and new object states</SheetDescription>
          </SheetHeader>
          <div className="mt-6 pr-2">
            <AuditDiff
              previous={selected?.previous_object}
              // a changed password is never stored, only noted in `changes`
              current={selected?.document_type === "user" ? { ...selected.new_object, ...selected.changes } : selected?.new_object}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
