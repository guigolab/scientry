"use client"

import { useEffect, useMemo, useState, useCallback, useRef } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table"
import {
  Check,
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  CircleAlert,
  Clock,
  X,
} from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { 
  getRecords,
  updateRecord,
  createRecord,
  deleteRecord,
  getRelatedRecords,
  type ResearchModel, 
  type ResearchFilter,
  type ResearchRecord 
} from "@/lib/api"
import { cn } from "@/lib/utils"
import { notify } from "@/lib/notify"
import { toMultiValues } from "@/lib/multi-value"
import { RecordDeleteModal } from "@/components/modals/record-delete-modal"

interface EditableRecord extends ResearchRecord {
  _isNew?: boolean
  _isModified?: boolean
  _isSaving?: boolean
  _hasError?: boolean
}

interface RecordsEditModalProps {
  open: boolean
  onClose: () => void
  projectId: string
  modelName: string
  currentModel: ResearchModel
  refModel: ResearchModel | null
  /** Models whose `reference_model` is this model — used to preview cascade-delete counts. */
  childModels?: ResearchModel[]
  onRecordsChange?: () => void
}

const PAGE_SIZE = 50
const SAVE_DEBOUNCE_MS = 500

function isEmptyValue(value: unknown): boolean {
  return value === "" || value === null || value === undefined || (Array.isArray(value) && value.length === 0)
}

/** Editable cell. Module-scope on purpose: defining it inside the modal remounted every input on each keystroke (focus loss). */
function EditableCell({
  field,
  value,
  onChange,
  label,
}: {
  field: ResearchFilter
  value: unknown
  onChange: (value: unknown) => void
  label: string
}) {
  const display = Array.isArray(value) ? value.join(", ") : value
  const [localValue, setLocalValue] = useState<unknown>(display)

  useEffect(() => {
    setLocalValue(display)
  }, [display])

  const commit = (next: unknown) => {
    setLocalValue(next)
    if (field.multi) {
      onChange(String(next).split(",").map((v) => v.trim()).filter(Boolean))
    } else {
      onChange(next)
    }
  }

  if (field.type === "select" && field.choices && !field.multi) {
    return (
      <select
        aria-label={label}
        value={(localValue as string) ?? ""}
        onChange={(e) => commit(e.target.value)}
        className="w-full rounded border-0 bg-transparent px-2 py-1 focus:ring-2 focus:ring-primary"
      >
        <option value="">Select...</option>
        {field.choices.map((choice) => (
          <option key={choice} value={choice}>
            {choice}
          </option>
        ))}
      </select>
    )
  }

  const type = field.type === "number" ? "number" : field.type === "date" ? "date" : "text"
  return (
    <Input
      type={type}
      aria-label={label}
      placeholder={field.multi ? "comma, separated" : undefined}
      value={(localValue as string | number) ?? ""}
      onChange={(e) =>
        commit(type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)
      }
      className="h-8 border-0 focus-visible:ring-2 focus-visible:ring-primary"
    />
  )
}

export function RecordsEditModal({
  open,
  onClose,
  projectId,
  modelName,
  currentModel,
  refModel,
  childModels = [],
  onRecordsChange,
}: RecordsEditModalProps) {
  const [records, setRecords] = useState<EditableRecord[]>([])
  const [totalRecords, setTotalRecords] = useState(0)

  // Pagination & lazy loading. Refs (not state) so a scroll event always sees the latest offset
  // and cannot fetch the same page twice.
  const [hasMore, setHasMore] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const nextOffsetRef = useRef(0)
  const loadingRef = useRef(false)
  const requestIdRef = useRef(0)
  const tableContainerRef = useRef<HTMLDivElement>(null)

  // Derived, so it can never drift from the rows (previously a separate counter).
  const unsavedChanges = useMemo(
    () => records.filter((r) => r._isNew || r._isModified || r._hasError).length,
    [records]
  )

  const fetchRecords = useCallback(
    async (append = false) => {
      if (!currentModel) return
      if (append && loadingRef.current) return

      const requestId = ++requestIdRef.current
      const offset = append ? nextOffsetRef.current : 0
      loadingRef.current = true
      if (append) setLoadingMore(true)

      try {
        const data = await getRecords(projectId, modelName, { offset, limit: PAGE_SIZE })
        if (requestId !== requestIdRef.current) return

        const fetched: EditableRecord[] = data.data || []
        const total = data.total || 0
        nextOffsetRef.current = offset + fetched.length
        setTotalRecords(total)
        setHasMore(fetched.length > 0 && nextOffsetRef.current < total)
        setRecords((prev) => {
          if (!append) {
            // Keep unsaved new rows on top across a refresh.
            return [...prev.filter((r) => r._isNew), ...fetched]
          }
          const seen = new Set(prev.map((r) => r.item_id))
          return [...prev, ...fetched.filter((r) => !seen.has(r.item_id))]
        })
      } catch (error) {
        if (requestId === requestIdRef.current) notify.error(error)
      } finally {
        if (requestId === requestIdRef.current) {
          loadingRef.current = false
          setLoadingMore(false)
        }
      }
    },
    [projectId, modelName, currentModel]
  )

  // Load records when modal opens
  useEffect(() => {
    if (open && currentModel) {
      nextOffsetRef.current = 0
      setRecords([])
      void fetchRecords(false)
    }
  }, [open, currentModel, fetchRecords])

  // Lazy loading on scroll
  const handleScroll = useCallback(() => {
    const el = tableContainerRef.current
    if (!el || loadingRef.current || !hasMore) return
    if (el.scrollTop + el.clientHeight >= el.scrollHeight * 0.8) {
      void fetchRecords(true)
    }
  }, [hasMore, fetchRecords])

  useEffect(() => {
    if (!open) return
    const container = tableContainerRef.current
    if (!container) return
    container.addEventListener("scroll", handleScroll)
    return () => container.removeEventListener("scroll", handleScroll)
  }, [open, handleScroll, records.length])

  // One debounce timer per (record, field), keyed by item_id so inserts/deletes never shift them.
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  // (record, field) pairs that are scheduled or in flight; a row stays "modified" until its last one settles.
  const pendingRef = useRef<Set<string>>(new Set())

  const patchRecord = useCallback((itemId: string, patch: Partial<EditableRecord>) => {
    setRecords((prev) => prev.map((r) => (r.item_id === itemId ? { ...r, ...patch } : r)))
  }, [])

  const hasPending = (itemId: string) =>
    Array.from(pendingRef.current).some((k) => k.startsWith(`${itemId}\u0000`))

  /** Cleared inputs are sent as null so the backend actually clears the field. */
  const toPayloadValue = (field: ResearchFilter | undefined, value: unknown) => {
    if (isEmptyValue(value)) return field?.multi ? [] : null
    if (field?.type === "number" && !Array.isArray(value)) return Number(value)
    return value
  }

  const handleCellEdit = useCallback(
    (itemId: string, fieldKey: string, newValue: unknown) => {
      const field = currentModel.fields.find((f) => f.key === fieldKey)

      setRecords((prev) =>
        prev.map((r) => {
          if (r.item_id !== itemId || r[fieldKey] === newValue) return r
          return { ...r, [fieldKey]: newValue, _isModified: true, _hasError: false }
        })
      )

      // Unsaved new rows are saved explicitly (row "Save"); only persisted records autosave.
      const record = records.find((r) => r.item_id === itemId)
      if (!record || record._isNew || record[fieldKey] === newValue) return

      const timerKey = `${itemId}\u0000${fieldKey}`
      pendingRef.current.add(timerKey)
      if (debounceTimers.current[timerKey]) clearTimeout(debounceTimers.current[timerKey])

      debounceTimers.current[timerKey] = setTimeout(async () => {
        delete debounceTimers.current[timerKey]
        patchRecord(itemId, { _isSaving: true })
        try {
          await updateRecord(projectId, modelName, itemId, {
            [fieldKey]: toPayloadValue(field, newValue),
          })
          pendingRef.current.delete(timerKey)
          patchRecord(itemId, { _isSaving: false, _isModified: hasPending(itemId), _hasError: false })
          onRecordsChange?.()
        } catch (error) {
          pendingRef.current.delete(timerKey)
          notify.error(error)
          patchRecord(itemId, { _isSaving: false, _hasError: true })
        }
      }, SAVE_DEBOUNCE_MS)
    },
    [records, currentModel, projectId, modelName, onRecordsChange, patchRecord]
  )

  // Drop pending timers when the modal closes/unmounts (the unsaved-changes confirm already warned).
  useEffect(() => {
    const timers = debounceTimers.current
    const pending = pendingRef.current
    return () => {
      Object.values(timers).forEach(clearTimeout)
      pending.clear()
    }
  }, [open])

  // Add new record (client-only until the row's Save is pressed)
  const handleAddRecord = useCallback(() => {
    if (!currentModel) return

    const newRecord: EditableRecord = {
      item_id: `new_${Date.now()}`,
      _isNew: true,
      _isModified: true,
    }
    if (refModel) newRecord.reference_id = ""

    currentModel.fields.forEach((field) => {
      newRecord[field.key] = field.multi ? [] : ""
    })

    setRecords((prev) => [newRecord, ...prev])
    tableContainerRef.current?.scrollTo({ top: 0 })
  }, [currentModel, refModel])

  const handleSaveNew = useCallback(
    async (record: EditableRecord) => {
      const data: Record<string, unknown> = {}
      Object.keys(record).forEach((key) => {
        if (key.startsWith("_") || key === "item_id") return
        if (isEmptyValue(record[key])) return
        const field = currentModel.fields.find((f) => f.key === key)
        data[key] = field?.type === "number" && !Array.isArray(record[key]) ? Number(record[key]) : record[key]
      })

      patchRecord(record.item_id, { _isSaving: true })
      try {
        await createRecord(projectId, modelName, data)
        notify.success("Record created")
        onRecordsChange?.()
        // The server derives item_id from the ID fields, so drop the draft row and load the real one.
        setRecords((prev) => prev.filter((r) => r.item_id !== record.item_id))
        await fetchRecords(false)
      } catch (error) {
        notify.error(error)
        patchRecord(record.item_id, { _isSaving: false, _hasError: true })
      }
    },
    [currentModel, projectId, modelName, onRecordsChange, patchRecord, fetchRecords]
  )

  // Delete confirmation (Level 1 / 2, per master plan §22.3)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [itemIdToDelete, setItemIdToDelete] = useState<string | null>(null)
  const [relatedCount, setRelatedCount] = useState<number | null>(null)

  const removeRecordLocally = useCallback((itemId: string, wasPersisted: boolean) => {
    setRecords((prev) => prev.filter((r) => r.item_id !== itemId))
    if (wasPersisted) setTotalRecords((prev) => Math.max(0, prev - 1))
  }, [])

  // Unsaved new rows are removed immediately (nothing to cascade); persisted records go through
  // the related-records preview dialog.
  const handleDeleteRecord = useCallback(
    async (record: EditableRecord) => {
      if (record._isNew) {
        removeRecordLocally(record.item_id, false)
        return
      }

      setItemIdToDelete(record.item_id)
      setRelatedCount(null)
      setDeleteDialogOpen(true)

      if (childModels.length === 0) {
        setRelatedCount(0)
        return
      }

      try {
        const results = await Promise.all(
          childModels.map((m) => getRelatedRecords(projectId, m.name, record.item_id, { limit: 1 }))
        )
        setRelatedCount(results.reduce((sum, r) => sum + (r.total || 0), 0))
      } catch (error) {
        notify.error(error)
        setRelatedCount(0)
      }
    },
    [childModels, projectId, removeRecordLocally]
  )

  const handleConfirmDelete = useCallback(async () => {
    if (itemIdToDelete === null) return
    const message = await deleteRecord(projectId, modelName, itemIdToDelete)
    notify.success(message)
    onRecordsChange?.()
    removeRecordLocally(itemIdToDelete, true)
    setItemIdToDelete(null)
  }, [itemIdToDelete, projectId, modelName, onRecordsChange, removeRecordLocally])

  // Closing with unsaved work asks first (Level 1 confirm).
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false)

  const handleClose = () => {
    if (unsavedChanges > 0) {
      setShowUnsavedConfirm(true)
      return
    }
    onClose()
  }

  const handleConfirmClose = () => {
    setShowUnsavedConfirm(false)
    onClose()
  }

  const recordToDelete = itemIdToDelete !== null ? records.find((r) => r.item_id === itemIdToDelete) : undefined

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent
        showCloseButton={false}
        className="top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 sm:max-w-none"
      >
        <header className="border-b bg-background">
          <div className="flex h-14 items-center justify-between gap-3 px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <DialogTitle className="truncate text-lg font-semibold">Editing {modelName}</DialogTitle>
              <Badge variant="outline" className="gap-2">
                <span className="size-2 rounded-full bg-green-500" aria-hidden />
                Autosave on
              </Badge>
              {unsavedChanges > 0 && (
                <Badge variant="secondary">
                  {unsavedChanges} unsaved change{unsavedChanges > 1 ? "s" : ""}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button onClick={handleAddRecord} size="sm" variant="outline">
                <Plus className="size-4" />
                Add Record
              </Button>
              <Button onClick={handleClose}>Done</Button>
            </div>
          </div>
        </header>

        <DialogDescription className="border-b px-4 py-2 text-sm text-muted-foreground lg:px-6">
          Changes to existing records save automatically. New rows save when you press{" "}
          <Check className="inline size-3.5 align-text-bottom" aria-label="Save row" />.{" "}
          {totalRecords} {totalRecords === 1 ? "record" : "records"} in {projectId}.
        </DialogDescription>

        <div className="min-h-0 flex-1 overflow-auto p-4">
          <Card>
            <div ref={tableContainerRef} className="max-h-[calc(100dvh-12rem)] overflow-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-background">
                  <TableRow>
                    {refModel && <TableHead className="min-w-[150px]">{refModel.name}</TableHead>}
                    {currentModel.fields.map((field) => {
                      const isIdField = currentModel.id_format.includes(field.key)
                      return (
                        <TableHead key={field.key} className="min-w-[150px]">
                          <div className="flex items-center gap-2">
                            {field.key}
                            {isIdField && (
                              <Badge variant="outline" className="text-xs">
                                ID
                              </Badge>
                            )}
                            {field.required && (
                              <Badge variant="secondary" className="text-xs">
                                Required
                              </Badge>
                            )}
                          </div>
                        </TableHead>
                      )
                    })}
                    <TableHead className="w-[110px]">
                      <span className="sr-only">Row status and actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((record) => (
                    <TableRow
                      key={record.item_id}
                      className={cn(
                        "hover:bg-muted/50",
                        record._isNew && "bg-primary/5",
                        record._isModified && !record._isNew && "bg-amber-500/10",
                        record._hasError && "bg-destructive/10"
                      )}
                    >
                      {refModel && (
                        <TableCell className={record._isNew ? "p-0" : undefined}>
                          {record._isNew ? (
                            <Input
                              aria-label={`${refModel.name} reference ID`}
                              placeholder={`${refModel.name} ID`}
                              value={(record.reference_id as string) ?? ""}
                              onChange={(e) => handleCellEdit(record.item_id, "reference_id", e.target.value)}
                              className="h-8 border-0 focus-visible:ring-2 focus-visible:ring-primary"
                            />
                          ) : (
                            record.reference_id || "-"
                          )}
                        </TableCell>
                      )}

                      {currentModel.fields.map((field) => {
                        const isIdField = currentModel.id_format.includes(field.key)
                        const isEditable = !isIdField || record._isNew

                        return (
                          <TableCell key={field.key} className="p-0">
                            {isEditable ? (
                              <EditableCell
                                field={field}
                                value={record[field.key]}
                                label={`${field.key} for ${record._isNew ? "new record" : record.item_id}`}
                                onChange={(value) => handleCellEdit(record.item_id, field.key, value)}
                              />
                            ) : (
                              <div className="px-2 py-1">
                                {field.type === "select" && field.multi
                                  ? toMultiValues(record[field.key]).join(", ") || "-"
                                  : Array.isArray(record[field.key])
                                    ? record[field.key].join(", ")
                                    : record[field.key]?.toString() || "-"}
                              </div>
                            )}
                          </TableCell>
                        )
                      })}

                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          {record._isSaving ? (
                            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Saving" />
                          ) : record._hasError ? (
                            <CircleAlert className="size-4 text-destructive" aria-label="Save failed, edit the cell to retry" />
                          ) : record._isModified && !record._isNew ? (
                            <Clock className="size-4 text-amber-600 dark:text-amber-400" aria-label="Pending save" />
                          ) : !record._isNew ? (
                            <CheckCircle2 className="size-4 text-green-600 dark:text-green-400" aria-label="Saved" />
                          ) : null}
                          {record._isNew && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => void handleSaveNew(record)}
                              disabled={record._isSaving}
                              aria-label="Save new record"
                            >
                              <Check />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => void handleDeleteRecord(record)}
                            aria-label={record._isNew ? "Discard new record" : `Delete ${record.item_id}`}
                          >
                            {record._isNew ? <X /> : <Trash2 className="text-destructive" />}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}

                  {loadingMore && (
                    <TableRow>
                      <TableCell colSpan={currentModel.fields.length + (refModel ? 2 : 1)} className="py-8 text-center">
                        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" aria-label="Loading more" />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>

          <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Showing {records.filter((r) => !r._isNew).length} of {totalRecords} records
            </span>
            {hasMore && <span>Scroll down to load more</span>}
          </div>
        </div>

        {recordToDelete && (
          <RecordDeleteModal
            open={deleteDialogOpen}
            onOpenChange={(next) => {
              setDeleteDialogOpen(next)
              if (!next) setItemIdToDelete(null)
            }}
            recordId={recordToDelete.item_id}
            modelName={modelName}
            relatedCount={relatedCount}
            childModelNames={childModels.map((m) => m.name)}
            onConfirm={handleConfirmDelete}
          />
        )}

        <AlertDialog open={showUnsavedConfirm} onOpenChange={setShowUnsavedConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Unsaved changes</AlertDialogTitle>
              <AlertDialogDescription>
                You have {unsavedChanges} unsaved change{unsavedChanges !== 1 ? "s" : ""}. Leaving now
                discards new rows and any edit that hasn&apos;t finished saving.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Stay</AlertDialogCancel>
              <AlertDialogAction onClick={handleConfirmClose}>Leave</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  )
}
