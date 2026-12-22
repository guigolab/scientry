"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { PageHeader } from "@/components/page-header"
import { AuditLogsPageSkeleton } from "@/components/skeletons/layout-skeletons"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { FileText, Folder, User, Loader2, Tag, CalendarRange } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import { getAuditLogs, getUsers, fetchProjects, type AuditLog } from "@/lib/api"
import { AuditDiff } from "@/components/audit-diff"
import { AuditLogList } from "@/components/audit-log-list"
import { AUDIT_ACTIONS, AUDIT_DOCUMENT_TYPES } from "@/lib/audit"
import { useRegisterShortcuts } from "@/components/keyboard-shortcuts-provider"
import { notify } from "@/lib/notify"
import { AuditFeedSkeleton } from "@/components/skeletons/layout-skeletons"

const LIMIT = 10

interface AuditLogsPageClientProps {
  /** Server-fetched first page + filter dropdown options (see `app/admin/audit-logs/page.tsx`) —
   * seeds initial state so the feed and filters render immediately on first paint. */
  initialLogs: AuditLog[]
  initialTotal: number
  initialUsers: string[]
  initialProjects: string[]
}

export function AuditLogsPageClient({
  initialLogs,
  initialTotal,
  initialUsers,
  initialProjects,
}: AuditLogsPageClientProps) {
  const { user } = useAuth()
  const documentIdRef = useRef<HTMLInputElement>(null)
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(initialLogs)
  const [total, setTotal] = useState(initialTotal)
  const [loading, setLoading] = useState(false)
  const [hasMore, setHasMore] = useState(initialLogs.length === LIMIT && initialLogs.length < initialTotal)
  const [showChangesModal, setShowChangesModal] = useState(false)
  const [selectedChanges, setSelectedChanges] = useState<{
    previous_object: Record<string, any> | null
    new_object: Record<string, any> | null
  }>({ previous_object: null, new_object: null })

  // Filter states
  const [documentType, setDocumentType] = useState<string>("all")
  const [documentId, setDocumentId] = useState("")
  const [projectId, setProjectId] = useState<string>("all")
  const [userFilter, setUserFilter] = useState<string>("all")
  const [action, setAction] = useState<string>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")

  useRegisterShortcuts({
    focusSearch: () => documentIdRef.current?.focus(),
    labels: { focusSearch: "Focus document ID search" },
  })

  // For infinite scroll
  const offsetRef = useRef(initialLogs.length)
  const observerTarget = useRef<HTMLDivElement>(null)
  const isLoadingRef = useRef(false)
  // Monotonic id so a response for superseded filters is dropped instead of blocking new requests.
  const requestIdRef = useRef(0)
  const skipOptionsRefetchRef = useRef(initialUsers.length > 0 || initialProjects.length > 0)

  // The very first reset-and-reload (once `useAuth()` resolves, with default filters) would just
  // re-fetch what the server component already fetched — skip it once.
  const skipNextResetRef = useRef(initialLogs.length > 0 || initialTotal > 0)

  // Options for filters
  const [users, setUsers] = useState<string[]>(initialUsers)
  const [projects, setProjects] = useState<string[]>(initialProjects)

  const loadUsers = useCallback(async () => {
    try {
      const response = await getUsers({ limit: 10000 })
      setUsers(response.data.map((u) => u.name))
    } catch (error) {
      notify.error(error)
    }
  }, [])

  const loadProjects = useCallback(async () => {
    if (!user) return
    try {
      const response = await fetchProjects(
        {
          limit: 10000,
        },
        user.role,
        user.name
      )
      setProjects(response.data.map((p) => p.project_id))
    } catch (error) {
      notify.error(error)
    }
  }, [user])

  const loadAuditLogs = useCallback(async (reset: boolean = false, currentOffset?: number) => {
    if (!user) return
    // "Load more" never overlaps another request; a filter reset always supersedes whatever is in flight.
    if (!reset && isLoadingRef.current) return

    const requestId = ++requestIdRef.current
    isLoadingRef.current = true
    try {
      setLoading(true)
      const offsetToUse = reset ? 0 : (currentOffset !== undefined ? currentOffset : 0)

      const response = await getAuditLogs({
        documentType: documentType !== "all" ? documentType : undefined,
        documentId: documentId || undefined,
        projectId: projectId !== "all" ? projectId : undefined,
        user: userFilter !== "all" ? userFilter : undefined,
        action: action !== "all" ? action : undefined,
        from: dateFrom ? new Date(dateFrom).toISOString() : undefined,
        to: dateTo ? new Date(`${dateTo}T23:59:59.999`).toISOString() : undefined,
        limit: LIMIT,
        offset: offsetToUse,
        sortOrder: "desc",
      })

      if (requestId !== requestIdRef.current) return
      offsetRef.current = offsetToUse + response.data.length
      setAuditLogs((prev) => (reset ? response.data : [...prev, ...response.data]))
      setHasMore(response.data.length > 0 && offsetRef.current < response.total)
      setTotal(response.total)
    } catch (error) {
      if (requestId === requestIdRef.current) notify.error(error)
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false)
        isLoadingRef.current = false
      }
    }
  }, [user, documentType, documentId, projectId, userFilter, action, dateFrom, dateTo])

  useEffect(() => {
    // The server component already fetched the dropdown options; don't repeat the limit:10000 calls on mount.
    if (skipOptionsRefetchRef.current) {
      skipOptionsRefetchRef.current = false
      return
    }
    loadUsers()
    loadProjects()
  }, [loadUsers, loadProjects])

  // Initial load and reset when filters change
  useEffect(() => {
    if (!user) return
    if (skipNextResetRef.current) {
      skipNextResetRef.current = false
      return
    }
    setAuditLogs([])
    offsetRef.current = 0
    setHasMore(true)
    loadAuditLogs(true, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, documentType, documentId, projectId, userFilter, action, dateFrom, dateTo])

  // Infinite scroll observer
  useEffect(() => {
    if (!hasMore || loading || isLoadingRef.current) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !isLoadingRef.current) {
          loadAuditLogs(false, offsetRef.current)
        }
      },
      { threshold: 0.1 }
    )

    const currentTarget = observerTarget.current
    if (currentTarget) {
      observer.observe(currentTarget)
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget)
      }
    }
  }, [hasMore, loading, loadAuditLogs])

  const handleShowChanges = (log: AuditLog) => {
    setSelectedChanges({
      previous_object: log.previous_object && Object.keys(log.previous_object).length > 0 ? log.previous_object : null,
      new_object: log.new_object && Object.keys(log.new_object).length > 0 ? log.new_object : null,
    })
    setShowChangesModal(true)
  }

  if (!user) {
    return <AuditLogsPageSkeleton />
  }

  return (
    <>
      <PageHeader title="Audit Logs" description="Track all system activities and changes" />

      <div className="flex flex-col gap-6 p-4 lg:p-6">
            {/* Filters */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2">
                  <FileText className="size-4" />
                  Document Type
                </label>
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

              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2">
                  <Tag className="size-4" />
                  Action
                </label>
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

              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2">
                  <FileText className="size-4" />
                  Document ID
                </label>
                <Input
                  placeholder="Search ID..."
                  value={documentId}
                  ref={documentIdRef}
                  aria-label="Search by document ID"
                  onChange={(e) => setDocumentId(e.target.value)}
                  className="w-full"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2">
                  <Folder className="size-4" />
                  Project
                </label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="All Projects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Projects</SelectItem>
                    {projects.map((proj) => (
                      <SelectItem key={proj} value={proj}>
                        {proj}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2">
                  <User className="size-4" />
                  User
                </label>
                <Select value={userFilter} onValueChange={setUserFilter}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="All Users" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Users</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2">
                  <CalendarRange className="size-4" />
                  From
                </label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full" />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-2">
                  <CalendarRange className="size-4" />
                  To
                </label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full" />
              </div>
            </div>

            {/* Audit Logs Cards */}
            {loading && auditLogs.length === 0 ? (
              <AuditFeedSkeleton count={6} />
            ) : auditLogs.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <p className="text-muted-foreground">No audit logs found</p>
                </CardContent>
              </Card>
            ) : (
              <AuditLogList logs={auditLogs} onShowChanges={handleShowChanges} />
            )}

            {/* Infinite Scroll Trigger */}
            {hasMore && (
              <div ref={observerTarget} className="flex items-center justify-center py-8">
                {loading && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-6 animate-spin" />
                    <span>Loading more...</span>
                  </div>
                )}
              </div>
            )}

            {/* Total Count */}
            {auditLogs.length > 0 && (
              <div className="text-sm text-muted-foreground text-center">
                Showing {auditLogs.length} of {total} logs
              </div>
            )}

            {/* Changes Sidebar */}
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
    </>
  )
}
