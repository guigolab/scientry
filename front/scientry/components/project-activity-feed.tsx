"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { LoadFailed } from "@/components/empty-state"
import { AuditLogList } from "@/components/audit-log-list"
import { getProjectAuditLogs } from "@/lib/api"
import { notify } from "@/lib/notify"
import { AUDIT_ACTIONS, AUDIT_DOCUMENT_TYPES, auditDayRange } from "@/lib/audit"
import type { AuditLog } from "@/types"

const LIMIT = 15

interface ProjectActivityFeedProps {
  projectId: string
}

/**
 * Recent activity for a single project, via the project-access-gated
 * `GET /projects/{id}/audit-logs` endpoint — usable by any project member, not just admins.
 */
export function ProjectActivityFeed({ projectId }: ProjectActivityFeedProps) {
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [offset, setOffset] = useState(0)

  const [documentType, setDocumentType] = useState<string>("all")
  const [action, setAction] = useState<string>("all")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")

  const requestIdRef = useRef(0)
  const loadLogs = useCallback(
    async (nextOffset: number, replace: boolean) => {
      // Answers for superseded filters must not overwrite newer results.
      const requestId = ++requestIdRef.current
      setLoading(true)
      try {
        const response = await getProjectAuditLogs(projectId, {
          documentType: documentType !== "all" ? documentType : undefined,
          action: action !== "all" ? action : undefined,
          ...auditDayRange(from, to),
          limit: LIMIT,
          offset: nextOffset,
          sortOrder: "desc",
        })
        if (requestId !== requestIdRef.current) return
        setLogs((prev) => (replace ? response.data : [...prev, ...response.data]))
        setTotal(response.total)
        setOffset(nextOffset + response.data.length)
        setLoadFailed(false)
      } catch (error) {
        if (requestId !== requestIdRef.current) return
        notify.error(error)
        if (replace) setLogs([])
        setLoadFailed(true)
      } finally {
        if (requestId === requestIdRef.current) setLoading(false)
      }
    },
    [projectId, documentType, action, from, to]
  )

  useEffect(() => {
    loadLogs(0, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, documentType, action, from, to])

  const hasMore = logs.length < total

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="activity-type" className="text-xs">Document Type</Label>
          <Select value={documentType} onValueChange={setDocumentType}>
            <SelectTrigger id="activity-type" className="w-full">
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {AUDIT_DOCUMENT_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="activity-action" className="text-xs">Action</Label>
          <Select value={action} onValueChange={setAction}>
            <SelectTrigger id="activity-action" className="w-full">
              <SelectValue placeholder="All Actions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Actions</SelectItem>
              {AUDIT_ACTIONS.map((a) => (
                <SelectItem key={a} value={a}>
                  {a.charAt(0).toUpperCase() + a.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="activity-from" className="text-xs">From</Label>
          <Input id="activity-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="activity-to" className="text-xs">To</Label>
          <Input id="activity-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      {loading && logs.length === 0 ? (
        <div className="flex items-center justify-center py-12">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-6 animate-spin" />
            Loading...
          </div>
        </div>
      ) : logs.length === 0 && loadFailed ? (
        <LoadFailed what="the activity" onRetry={() => loadLogs(0, true)} />
      ) : logs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <p className="text-muted-foreground">No activity recorded yet</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <AuditLogList logs={logs} showProject={false} />
          {hasMore && (
            <div className="flex justify-center py-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadLogs(offset, false)}
                disabled={loading}
              >
                {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Load more
              </Button>
            </div>
          )}
          <div className="text-center text-sm text-muted-foreground">
            Showing {logs.length} of {total}
          </div>
        </>
      )}
    </div>
  )
}
