"use client"

import { useCallback, useEffect, useState } from "react"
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { AuditLogList } from "@/components/audit-log-list"
import { AuditDiff } from "@/components/audit-diff"
import { getProjectAuditLogs } from "@/lib/api"
import { notify } from "@/lib/notify"
import { AUDIT_ACTIONS, AUDIT_DOCUMENT_TYPES } from "@/lib/audit"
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
  const [offset, setOffset] = useState(0)

  const [documentType, setDocumentType] = useState<string>("all")
  const [action, setAction] = useState<string>("all")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")

  const [showChangesModal, setShowChangesModal] = useState(false)
  const [selectedChanges, setSelectedChanges] = useState<{
    previous_object: Record<string, unknown> | null
    new_object: Record<string, unknown> | null
  }>({ previous_object: null, new_object: null })

  const loadLogs = useCallback(
    async (nextOffset: number, replace: boolean) => {
      setLoading(true)
      try {
        const response = await getProjectAuditLogs(projectId, {
          documentType: documentType !== "all" ? documentType : undefined,
          action: action !== "all" ? action : undefined,
          from: from ? new Date(from).toISOString() : undefined,
          to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
          limit: LIMIT,
          offset: nextOffset,
          sortOrder: "desc",
        })
        setLogs((prev) => (replace ? response.data : [...prev, ...response.data]))
        setTotal(response.total)
        setOffset(nextOffset + response.data.length)
      } catch (error) {
        notify.error(error)
      } finally {
        setLoading(false)
      }
    },
    [projectId, documentType, action, from, to]
  )

  useEffect(() => {
    loadLogs(0, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, documentType, action, from, to])

  const handleShowChanges = (log: AuditLog) => {
    setSelectedChanges({
      previous_object:
        log.previous_object && Object.keys(log.previous_object).length > 0 ? log.previous_object : null,
      new_object: log.new_object && Object.keys(log.new_object).length > 0 ? log.new_object : null,
    })
    setShowChangesModal(true)
  }

  const hasMore = logs.length < total

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label className="text-xs">Document Type</Label>
          <Select value={documentType} onValueChange={setDocumentType}>
            <SelectTrigger className="w-full">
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
          <Label className="text-xs">Action</Label>
          <Select value={action} onValueChange={setAction}>
            <SelectTrigger className="w-full">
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
          <Label className="text-xs">From</Label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">To</Label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      {loading && logs.length === 0 ? (
        <div className="flex items-center justify-center py-12">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-6 animate-spin" />
            Loading...
          </div>
        </div>
      ) : logs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <p className="text-muted-foreground">No activity recorded yet</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <AuditLogList logs={logs} showProject={false} onShowChanges={handleShowChanges} />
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

      <Sheet open={showChangesModal} onOpenChange={setShowChangesModal}>
        <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Changes</SheetTitle>
            <SheetDescription>View the differences between previous and new object states</SheetDescription>
          </SheetHeader>
          <div className="mt-6 pr-2">
            <AuditDiff previous={selectedChanges.previous_object} current={selectedChanges.new_object} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
