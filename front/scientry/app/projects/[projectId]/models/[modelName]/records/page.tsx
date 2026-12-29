"use client"

import { useEffect, useState, useCallback, useMemo, useRef } from "react"
import { useParams, useRouter, useSearchParams, notFound } from "next/navigation"
import dynamic from "next/dynamic"
import { mutate } from "swr"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table"
import {
  Sheet,
  SheetContent,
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { 
  Loader2, 
  Plus, 
  Upload, 
  Download, 
  ChartBar, 
  Edit, 
  Eye, 
  Trash2,
  Filter,
  FilterX,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  Link as LinkIcon,
  Pencil,
  Monitor,
  MoreHorizontal,
} from "lucide-react"
import { 
  getRecords,
  getRelatedRecords,
  deleteRecord,
  deleteRecords,
  deleteSelectedRecords,
  downloadSelectedRecordsTsv,
  getModelFieldStats,
  type ResearchRecord
} from "@/lib/api"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { notify } from "@/lib/notify"
import useSWR from "swr"
import { projectLookupKey, projectLookupFetcher } from "@/lib/swr-config"
import { safeDecode, seg } from "@/lib/url"
import { useProject } from "@/contexts/project-context"
import { Gated } from "@/components/gated"
import { EmptyState, LoadFailed } from "@/components/empty-state"
import { FieldLabel } from "@/components/field-label"
import { Skeleton } from "@/components/ui/skeleton"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Label } from "@/components/ui/label"
import { RecordsEditModal } from "@/components/records-edit-modal"
import { RecordFormSheet } from "@/components/record-form-sheet"
import { ReferenceRecordSelect } from "@/components/reference-record-select"
import { RecordDeleteModal } from "@/components/modals/record-delete-modal"
import { BulkDeleteRecordsModal } from "@/components/modals/bulk-delete-records-modal"
import { toMultiValues } from "@/lib/multi-value"
import { SelectedDeleteModal } from "@/components/modals/selected-delete-modal"
import { TsvExportModal } from "@/components/modals/tsv-export-modal"
import type { AdHocChart } from "@/components/modals/chart-creation-modal"
import { ChartCard } from "@/components/charts/chart-card"
import { bucketStatsByMonth, toDistribution } from "@/lib/chart-utils"
import { cn, lastPageOffset } from "@/lib/utils"
import { humanizeKey } from "@/lib/humanize"
import {
  DEFAULT_LIST_OPERATOR,
  DEFAULT_TEXT_OPERATOR,
  listQueryOperators,
  operatorLabel,
  stringQueryOperators,
  numberQueryOperators,
} from "@/lib/filter-operators"
import {
  buildRecordsSearchParams,
  dateRange,
  filtersToApiParams,
  parseRecordsSearchParams,
  recordsSearchParamsEqual,
  type FilterState,
} from "@/lib/records-filter-url"
import { useIsMobile } from "@/hooks/use-mobile"
import { useRegisterShortcuts } from "@/components/keyboard-shortcuts-provider"

// Split out of the initial records-page bundle: the TSV wizard and ad-hoc chart builder are
// only needed once a user opens those sheets/modals, and the chart components are only needed
// once a chart actually exists to render (ad-hoc charts or an active field visualization).
const TsvImportSheet = dynamic(() =>
  import("@/components/tsv-import-sheet").then((m) => m.TsvImportSheet)
)
const ChartCreationModal = dynamic(() =>
  import("@/components/modals/chart-creation-modal").then((m) => m.ChartCreationModal)
)
const TrendChart = dynamic(() =>
  import("@/components/charts/trend-chart").then((m) => m.TrendChart)
)
const DistributionChart = dynamic(() =>
  import("@/components/charts/distribution-chart").then((m) => m.DistributionChart)
)

const ARCHIVED_REASON = "This project is archived and read-only"
const PAGE_SIZE_OPTIONS = [25, 50, 100, 500]
const FROZEN_COL_WIDTH = 160
// Approximate row height (p-2 padding + one line of text + border) used to seed the virtualizer
// before it measures real rows; kept in sync with `measureElement` below for accuracy.
const ESTIMATED_ROW_HEIGHT = 45
// Above this row count the table body is windowed via @tanstack/react-virtual instead of
// rendering every `<tr>` — keeps large page sizes (e.g. 500) smooth without changing behavior
// for the common small-page case.
const VIRTUALIZE_THRESHOLD = 30

export default function RecordsPage() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const modelName = safeDecode(params.modelName as string)
  const isPhone = useIsMobile()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const initialUrlState = useRef(parseRecordsSearchParams(searchParams)).current
  const {
    projectId,
    project,
    schema,
    isArchived,
    canEditData,
  } = useProject()

  const currentModel = useMemo(() => {
    if (!schema) return null
    return (
      schema.models.find(
        (m) => m.name === modelName || m.name.toLowerCase() === modelName.toLowerCase()
      ) || null
    )
  }, [schema, modelName])

  const refModel = useMemo(() => {
    if (!currentModel?.reference_model || !schema) return null
    return schema.models.find((m) => m.name === currentModel.reference_model) || null
  }, [currentModel, schema])

  // Models that reference the current model — used to preview cascade-delete counts
  const childModels = useMemo(() => {
    if (!schema || !currentModel) return []
    return schema.models.filter((m) => m.reference_model === currentModel.name)
  }, [schema, currentModel])

  // Project-wide count for this model, independent of filters/search (Delete All acts on everything).
  const { data: projectLookup } = useSWR(projectLookupKey(projectId), projectLookupFetcher)
  const totalUnfiltered = currentModel ? (projectLookup?.[currentModel.name] ?? 0) : 0

  const [recordsLoading, setRecordsLoading] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const fetchIdRef = useRef(0)
  const [records, setRecords] = useState<ResearchRecord[]>([])
  const [totalRecords, setTotalRecords] = useState(0)
  const [selectedRecord, setSelectedRecord] = useState<ResearchRecord | null>(null)
  
  // Pagination
  const [offset, setOffset] = useState(initialUrlState.offset)
  const [limit, setLimit] = useState(initialUrlState.limit)
  const [pageInput, setPageInput] = useState(String(Math.floor(initialUrlState.offset / initialUrlState.limit) + 1))
  
  // Sorting
  const [sortColumn, setSortColumn] = useState<string | null>(initialUrlState.sortColumn)
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>(initialUrlState.sortOrder)
  
  // Filtering — seeded from URL so shareable filtered views survive reload (§22.4)
  const [activeFilters, setActiveFilters] = useState<Record<string, FilterState>>(
    initialUrlState.activeFilters
  )
  const [globalSearch, setGlobalSearch] = useState(initialUrlState.globalSearch)
  const debouncedGlobalSearch = useDebouncedValue(globalSearch, 400)
  const [filterPanelOpen, setFilterPanelOpen] = useState(false)
  const [selectedFilterField, setSelectedFilterField] = useState<string>("")
  
  // Filter form state
  const [textFilterRule, setTextFilterRule] = useState<string>(DEFAULT_TEXT_OPERATOR)
  const [textFilterValue, setTextFilterValue] = useState("")
  const [selectFilterRule, setSelectFilterRule] = useState<string>(DEFAULT_LIST_OPERATOR)
  const [selectFilterValues, setSelectFilterValues] = useState<string[]>([])
  const [numberFilterRule, setNumberFilterRule] = useState("exact")
  const [numberFilterValue, setNumberFilterValue] = useState<string>("")
  const [dateFilterStart, setDateFilterStart] = useState("")
  const [dateFilterEnd, setDateFilterEnd] = useState("")
  const [referenceFilterValue, setReferenceFilterValue] = useState<string | undefined>(undefined)

  // Field stats for the select-filter value picker (D-15): real distinct values, not just choices
  const [fieldStatsOptions, setFieldStatsOptions] = useState<{ value: string; count: number }[]>([])
  const [fieldStatsLoading, setFieldStatsLoading] = useState(false)
  
  // Sidebar states
  const [showRecordDetails, setShowRecordDetails] = useState(false)
  const [showImportSidebar, setShowImportSidebar] = useState(false)

  // Record form (create/edit)
  const [showRecordForm, setShowRecordForm] = useState(false)
  const [editingRecord, setEditingRecord] = useState<ResearchRecord | null>(null)
  
  // Modal states
  const [showEditModal, setShowEditModal] = useState(false)
  const [showExportModal, setShowExportModal] = useState(false)
  const [showChartModal, setShowChartModal] = useState(false)
  const [charts, setCharts] = useState<AdHocChart[]>([])

  // Record delete confirmation
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [recordToDelete, setRecordToDelete] = useState<ResearchRecord | null>(null)
  const [relatedCount, setRelatedCount] = useState<number | null>(null)

  // Bulk delete-all confirmation
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  // Row checkboxes: the chosen item_ids of the page being shown (cleared whenever the rows reload).
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [selectedDeleteOpen, setSelectedDeleteOpen] = useState(false)

  // Consume the `?action=new-record` / `?action=import-tsv` deep links from QuickActions.
  useEffect(() => {
    const action = searchParams.get("action")
    if (!action || !currentModel) return
    if (action !== "new-record" && action !== "import-tsv") return
    // Same gate as the buttons these links emulate: data-edit role and not archived.
    if (!canEditData || isArchived) {
      notify.info(isArchived ? ARCHIVED_REASON : "You don't have permission to add or import records")
    } else if (action === "new-record") {
      setEditingRecord(null)
      setShowRecordForm(true)
    } else {
      setShowImportSidebar(true)
    }
    // Strip only the action param; preserve shareable filter/sort state.
    const next = new URLSearchParams(searchParams.toString())
    next.delete("action")
    const qs = next.toString()
    router.replace(
      `/projects/${seg(projectId)}/models/${encodeURIComponent(modelName)}/records${qs ? `?${qs}` : ""}`,
      { scroll: false }
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, currentModel])

  // Keep the URL in sync with filter/sort/pagination state so views are shareable (§22.4).
  useEffect(() => {
    if (searchParams.get("action")) return
    const next = buildRecordsSearchParams({
      globalSearch: debouncedGlobalSearch,
      activeFilters,
      sortColumn,
      sortOrder,
      limit,
      offset,
    })
    if (recordsSearchParamsEqual(next, new URLSearchParams(searchParams.toString()))) return
    const qs = next.toString()
    router.replace(
      `/projects/${seg(projectId)}/models/${encodeURIComponent(modelName)}/records${qs ? `?${qs}` : ""}`,
      { scroll: false }
    )
  }, [
    debouncedGlobalSearch,
    activeFilters,
    sortColumn,
    sortOrder,
    limit,
    offset,
    projectId,
    modelName,
    router,
    searchParams,
  ])

  // Query params for the active filters + global search — shared by fetchRecords and the TSV
  // export modal's "apply current filters" toggle. Excludes pagination/sort.
  const filterParams = useMemo(() => {
    const params: Record<string, string> = {
      ...filtersToApiParams(activeFilters),
    }

    // The server matches the keyword against the record id and the text fields (any of them).
    if (debouncedGlobalSearch) params.q = debouncedGlobalSearch

    return params
  }, [activeFilters, debouncedGlobalSearch])

  // Fetch records from API
  const fetchRecords = useCallback(async () => {
    if (!currentModel) return

    // Responses for superseded filters/pages must not overwrite newer results.
    const fetchId = ++fetchIdRef.current
    try {
      setRecordsLoading(true)

      const params: Record<string, any> = {
        offset,
        limit,
        ...filterParams,
      }

      if (sortColumn && sortOrder) {
        params.sort_column = sortColumn
        params.sort_order = sortOrder
      }

      const data = await getRecords(projectId, modelName, params)
      if (fetchId !== fetchIdRef.current) return
      if (!data.data?.length && offset > 0 && data.total > 0) {
        setOffset(lastPageOffset(data.total, limit))
        return
      }
      setRecords(data.data || [])
      setSelectedIds(new Set())
      setTotalRecords(data.total || 0)
      setLoadFailed(false)
    } catch (error) {
      if (fetchId !== fetchIdRef.current) return
      notify.error(error)
      setRecords([])
      setTotalRecords(0)
      setLoadFailed(true)
    } finally {
      if (fetchId === fetchIdRef.current) setRecordsLoading(false)
    }
  }, [projectId, modelName, currentModel, offset, limit, sortColumn, sortOrder, filterParams])

  // Record create/edit/delete/import all change project-wide counts (the model layout's nav
  // badge and the model-detail page both read `projectLookupKey`) — revalidate that cache
  // alongside the records table itself instead of leaving it stale until the next navigation.
  const refreshAfterMutation = useCallback(() => {
    fetchRecords()
    mutate(projectLookupKey(projectId))
  }, [fetchRecords, projectId])

  useEffect(() => {
    if (currentModel) {
      fetchRecords()
    }
  }, [currentModel, fetchRecords])

  // Reset to page 1 only when the search term actually changes (not on mount, which would
  // discard an `?offset=` restored from the URL).
  const prevSearchRef = useRef(debouncedGlobalSearch)
  useEffect(() => {
    if (prevSearchRef.current === debouncedGlobalSearch) return
    prevSearchRef.current = debouncedGlobalSearch
    setOffset(0)
  }, [debouncedGlobalSearch])

  // Keep the "jump to page" input in sync with the current page
  useEffect(() => {
    setPageInput(String(Math.floor(offset / limit) + 1))
  }, [offset, limit])

  // Handle sorting
  const handleSort = (fieldKey: string) => {
    if (sortColumn === fieldKey) {
      if (sortOrder === "asc") {
        setSortOrder("desc")
      } else if (sortOrder === "desc") {
        setSortColumn(null)
        setSortOrder(null)
      } else {
        setSortOrder("asc")
      }
    } else {
      setSortColumn(fieldKey)
      setSortOrder("asc")
    }
    setOffset(0) // Reset to first page
  }

  // Handle filter application
  const applyFilter = () => {
    if (!selectedFilterField) return

    const field = currentModel?.fields.find((f) => f.key === selectedFilterField)
    if (!field && selectedFilterField !== "reference_id") return

    const newFilters = { ...activeFilters }
    delete newFilters[selectedFilterField] // an emptied value takes the filter away

    if (selectedFilterField === "reference_id") {
      if (referenceFilterValue) {
        newFilters[selectedFilterField] = {
          operator: "exact",
          value: referenceFilterValue,
        }
      }
    } else if (field?.type === "text") {
      if (textFilterValue) {
        newFilters[selectedFilterField] = {
          operator: textFilterRule,
          value: textFilterValue,
        }
      }
    } else if (field?.type === "select") {
      if (selectFilterValues.length > 0) {
        newFilters[selectedFilterField] = {
          operator: selectFilterRule,
          value: selectFilterValues,
        }
      }
    } else if (field?.type === "number") {
      if (numberFilterValue) {
        newFilters[selectedFilterField] = {
          operator: numberFilterRule,
          value: numberFilterValue,
        }
      }
    } else if (field?.type === "date") {
      if (dateFilterStart || dateFilterEnd) {
        newFilters[selectedFilterField] = {
          operator: "range",
          value: { gte: dateFilterStart, lte: dateFilterEnd },
        }
      }
    }

    setActiveFilters(newFilters)
    setFilterPanelOpen(false)
    resetFilterForm()
    setOffset(0)
  }

  const removeFilter = (key: string) => {
    const newFilters = { ...activeFilters }
    delete newFilters[key]
    setActiveFilters(newFilters)
    setOffset(0)
  }

  const clearAllFilters = () => {
    setActiveFilters({})
    setGlobalSearch("")
    setOffset(0)
  }

  const resetFilterForm = () => {
    setSelectedFilterField("")
    setTextFilterRule(DEFAULT_TEXT_OPERATOR)
    setTextFilterValue("")
    setSelectFilterRule(DEFAULT_LIST_OPERATOR)
    setSelectFilterValues([])
    setNumberFilterRule("exact")
    setNumberFilterValue("")
    setDateFilterStart("")
    setDateFilterEnd("")
    setReferenceFilterValue(undefined)
  }

  /** Re-open the filter popover pre-filled so chips are editable, not only removable (§22.4). */
  const editFilterChip = (key: string) => {
    const filter = activeFilters[key]
    if (!filter) return
    resetFilterForm()
    setSelectedFilterField(key)

    if (key === "reference_id") {
      setReferenceFilterValue(String(filter.value))
    } else {
      const field = currentModel?.fields.find((f) => f.key === key)
      if (field?.type === "text") {
        setTextFilterRule(String(filter.operator))
        setTextFilterValue(String(filter.value ?? ""))
      } else if (field?.type === "select") {
        setSelectFilterRule(String(filter.operator) as typeof selectFilterRule)
        setSelectFilterValues(Array.isArray(filter.value) ? filter.value.map(String) : [])
      } else if (field?.type === "number") {
        setNumberFilterRule(String(filter.operator))
        setNumberFilterValue(String(filter.value ?? ""))
      } else if (field?.type === "date") {
        const { gte = "", lte = "" } = dateRange(filter)
        setDateFilterStart(gte)
        setDateFilterEnd(lte)
      }
    }
    setFilterPanelOpen(true)
  }

  // Open edit mode modal
  const openEditMode = () => {
    setShowEditModal(true)
  }

  // Format date
  const formatDate = (date: any) => {
    if (!date) return ""
    const d = typeof date === "object" && date.$date ? new Date(date.$date) : new Date(date)
    return d.toLocaleString()
  }

  // Get filter chips
  const activeFilterChips = useMemo(() => {
    return Object.entries(activeFilters).map(([key, filter]) => {
      const field = currentModel?.fields.find((f) => f.key === key)
      let label = ""

      if (key === "reference_id") {
        label = `${refModel?.name || "Reference"}: ${filter.value}`
      } else if (field) {
        const name = humanizeKey(field.key)
        if (field.type === "text") {
          label = `${name} ${operatorLabel(filter.operator)}: "${filter.value}"`
        } else if (field.type === "select") {
          const displayValue = Array.isArray(filter.value) ? filter.value.join(", ") : filter.value
          label = `${name} ${operatorLabel(filter.operator)}: ${displayValue}`
        } else if (field.type === "number") {
          label = `${name} ${operatorLabel(filter.operator)}: ${filter.value}`
        } else if (field.type === "date") {
          const { gte, lte } = dateRange(filter)
          label = gte && lte ? `${name}: ${gte} – ${lte}` : gte ? `${name}: from ${gte}` : `${name}: until ${lte}`
        }
      }

      return { key, label }
    })
  }, [activeFilters, currentModel, refModel])

  // Get available fields for filtering
  const availableFields = useMemo(() => {
    const fields = currentModel?.fields || []
    const fieldList = fields.map((f) => ({
      key: f.key,
      label: humanizeKey(f.key),
      type: f.type,
      choices: f.choices,
    }))
    
    if (refModel) {
      fieldList.unshift({
        key: "reference_id",
        label: `${refModel.name} (Reference ID)`,
        type: "text" as const,
        choices: [],
      })
    }
    
    return fieldList
  }, [currentModel, refModel])

  // Fields offered to the ad-hoc chart builder — every model field, plus reference_id if linked
  const chartableFields = useMemo(() => {
    const fieldList = (currentModel?.fields || []).map((f) => ({
      key: f.key,
      label: humanizeKey(f.key),
      type: f.type,
    }))
    if (refModel) {
      fieldList.unshift({
        key: "reference_id",
        label: `${refModel.name} (Reference ID)`,
        type: "select",
      })
    }
    return fieldList
  }, [currentModel, refModel])

  const hasActiveFilters = Object.keys(filterParams).length > 0

  const addChart = (chart: AdHocChart) => {
    setCharts((prev) => [chart, ...prev])
  }

  const removeChart = (id: string) => {
    setCharts((prev) => prev.filter((c) => c.id !== id))
  }

  // Get selected field info
  const selectedField = useMemo(() => {
    if (selectedFilterField === "reference_id") {
      return { key: "reference_id", type: "text", choices: [] }
    }
    return currentModel?.fields.find((f) => f.key === selectedFilterField)
  }, [selectedFilterField, currentModel])

  // Fetch real distinct values for select-type filter fields (D-15), merged with static choices
  useEffect(() => {
    if (!currentModel || !selectedFilterField || selectedField?.type !== "select") {
      setFieldStatsOptions([])
      return
    }
    let cancelled = false
    setFieldStatsLoading(true)
    getModelFieldStats(projectId, modelName, selectedFilterField)
      .then((stats) => {
        if (cancelled) return
        const entries = Object.entries(stats)
          .filter(([key]) => key !== "No Entry" && key !== "No Value")
          .map(([value, count]) => ({ value, count }))
        setFieldStatsOptions(entries)
      })
      .catch(() => {
        if (!cancelled) setFieldStatsOptions([])
      })
      .finally(() => {
        if (!cancelled) setFieldStatsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [currentModel, selectedFilterField, selectedField, projectId, modelName])

  const selectChoiceOptions = useMemo(() => {
    const fromModel = selectedField?.choices || []
    const fromStats = fieldStatsOptions.map((o) => o.value)
    const merged = Array.from(new Set([...fromModel, ...fromStats]))
    return merged.map((choice) => ({
      value: choice,
      count: fieldStatsOptions.find((o) => o.value === choice)?.count,
    }))
  }, [selectedField, fieldStatsOptions])

  // Frozen (sticky) columns: reference id first, then id-format fields, in id_format order
  const frozenColumns = useMemo(() => {
    if (!currentModel) return [] as { key: string; label: string }[]
    const cols: { key: string; label: string }[] = []
    if (refModel) cols.push({ key: "reference_id", label: refModel.name })
    currentModel.id_format.forEach((key) => {
      const field = currentModel.fields.find((f) => f.key === key)
      if (field) cols.push({ key, label: key })
    })
    return cols
  }, [currentModel, refModel])

  const scrollableFields = useMemo(() => {
    if (!currentModel) return []
    return currentModel.fields.filter((f) => !currentModel.id_format.includes(f.key))
  }, [currentModel])

  const frozenCellStyle = (index: number): React.CSSProperties => ({
    left: index * FROZEN_COL_WIDTH,
    width: FROZEN_COL_WIDTH,
    minWidth: FROZEN_COL_WIDTH,
    maxWidth: FROZEN_COL_WIDTH,
  })

  const frozenCellClassName = (isLast: boolean) =>
    cn(
      "sticky z-10 bg-background group-hover:bg-muted/50 overflow-hidden text-ellipsis",
      isLast && "border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]"
    )

  // Frozen *header* cells need both left- and top-sticky (plus a higher z-index) so they stay
  // pinned through both scroll axes; non-frozen header cells only need top-sticky.
  const headerCellClassName = (isFrozen: boolean, isLastFrozen: boolean) =>
    cn(
      "sticky top-0 bg-background",
      isFrozen ? "z-30" : "z-20",
      isFrozen && isLastFrozen && "border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]"
    )

  // Total column count (frozen + scrollable + Created + Actions) — used to span the
  // virtualizer's top/bottom padding rows across the full table width.
  const totalColumnCount = frozenColumns.length + scrollableFields.length + 2

  // Windowing for the table body: only mounts real DOM rows for the visible slice of `records`,
  // with two spacer rows absorbing the space above/below so native `<table>` layout (and the
  // sticky frozen columns / sticky header above) keeps working unmodified.
  const tableContainerRef = useRef<HTMLDivElement>(null)
  const shouldVirtualize = records.length > VIRTUALIZE_THRESHOLD
  const rowVirtualizer = useVirtualizer({
    count: records.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    overscan: 10,
    enabled: shouldVirtualize,
  })
  const virtualRows = shouldVirtualize ? rowVirtualizer.getVirtualItems() : []
  const virtualPaddingTop = virtualRows.length > 0 ? virtualRows[0].start : 0
  const virtualPaddingBottom =
    virtualRows.length > 0 ? rowVirtualizer.getTotalSize() - virtualRows[virtualRows.length - 1].end : 0

  // New page / sort / filter → fresh row set, so start scrolled to the top instead of keeping
  // whatever scrollTop the previous page's (differently-sized) content left behind.
  useEffect(() => {
    tableContainerRef.current?.scrollTo({ top: 0 })
  }, [offset, sortColumn, sortOrder, filterParams])

  // --- Record form (create/edit) ---
  const openCreateForm = () => {
    setEditingRecord(null)
    setShowRecordForm(true)
  }

  const openEditForm = (record: ResearchRecord) => {
    setEditingRecord(record)
    setShowRecordForm(true)
  }

  const canCreateOrEdit = canEditData && !isArchived

  useRegisterShortcuts({
    focusSearch: () => searchInputRef.current?.focus(),
    createNew: canCreateOrEdit ? openCreateForm : undefined,
    toggleEdit: canCreateOrEdit ? openEditMode : undefined,
    labels: {
      focusSearch: "Focus keyword search",
      createNew: "Add record",
      toggleEdit: "Open edit mode",
    },
  })

  // --- Record delete (Level 1 / Level 2) ---
  const handleDeleteClick = async (record: ResearchRecord) => {
    setRecordToDelete(record)
    setRelatedCount(null)
    setDeleteDialogOpen(true)

    if (childModels.length === 0) {
      setRelatedCount(0)
      return
    }

    try {
      const results = await Promise.all(
        childModels.map((m) =>
          getRelatedRecords(projectId, m.name, record.item_id, { limit: 1 })
        )
      )
      setRelatedCount(results.reduce((sum, r) => sum + (r.total || 0), 0))
    } catch (error) {
      notify.error(error)
      setDeleteDialogOpen(false) // without the count it would not warn about the child records
    }
  }

  const handleConfirmDelete = async () => {
    if (!recordToDelete) return
    const message = await deleteRecord(projectId, modelName, recordToDelete.item_id)
    notify.success(message)
    setRecordToDelete(null)
    refreshAfterMutation()
  }

  const toggleSelected = (itemId: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (!next.delete(itemId)) next.add(itemId)
      return next
    })
  const allSelected = records.length > 0 && selectedIds.size === records.length

  const handleConfirmSelectedDelete = async () => {
    notify.success(await deleteSelectedRecords(projectId, modelName, [...selectedIds]))
    refreshAfterMutation()
  }

  const handleExportSelected = async () => {
    if (!currentModel) return
    try {
      await downloadSelectedRecordsTsv(projectId, currentModel, [...selectedIds])
    } catch (error) {
      notify.error(error)
    }
  }

  // --- Bulk delete-all (Level 3) ---
  const handleConfirmBulkDelete = async () => {
    const message = await deleteRecords(projectId, modelName)
    notify.success(message)
    setOffset(0)
    refreshAfterMutation()
  }

  // --- Pagination ---
  const totalPages = Math.max(1, Math.ceil(totalRecords / limit))
  const currentPage = Math.floor(offset / limit) + 1

  const handlePageSizeChange = (value: string) => {
    setLimit(Number(value))
    setOffset(0)
  }

  const handleJumpToPage = () => {
    const page = Number(pageInput)
    if (!Number.isFinite(page) || page < 1) {
      setPageInput(String(currentPage))
      return
    }
    const clamped = Math.min(Math.max(1, Math.floor(page)), totalPages)
    setOffset((clamped - 1) * limit)
  }

  if (!currentModel) {
    notFound()
  }

  return (
    <div className="space-y-6">
      {/* Action Bar: one primary action, then data actions; the destructive one is tucked into "More". */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Gated
            allowed={canEditData}
            disabledReason={isArchived ? ARCHIVED_REASON : null}
          >
            <Button onClick={openCreateForm}>
              <Plus className="size-4" />
              Add Record
            </Button>
          </Gated>

          <Gated
            allowed={canEditData}
            disabledReason={isArchived ? ARCHIVED_REASON : null}
          >
            <Button variant="outline" onClick={openEditMode}>
              <Edit className="size-4" />
              Edit in grid
            </Button>
          </Gated>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-2 py-1 text-sm">
              <span>{selectedIds.size} selected</span>
              <Button variant="outline" size="sm" onClick={() => void handleExportSelected()}>
                <Download className="size-4" />
                Export
              </Button>
              <Gated allowed={canEditData} disabledReason={isArchived ? ARCHIVED_REASON : null}>
                <Button variant="destructive" size="sm" onClick={() => setSelectedDeleteOpen(true)}>
                  <Trash2 className="size-4" />
                  Delete
                </Button>
              </Gated>
            </div>
          )}
          <Gated
            allowed={canEditData}
            disabledReason={isArchived ? ARCHIVED_REASON : null}
          >
            <Button variant="outline" onClick={() => setShowImportSidebar(true)}>
              <Upload className="size-4" />
              Import
            </Button>
          </Gated>

          <Button variant="outline" onClick={() => setShowExportModal(true)}>
            <Download className="size-4" />
            Export
          </Button>

          <Button variant="outline" onClick={() => setShowChartModal(true)}>
            <ChartBar className="size-4" />
            Chart
          </Button>

          {canEditData && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="More record actions">
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  disabled={isArchived || totalUnfiltered === 0}
                  onSelect={() => setBulkDeleteOpen(true)}
                  title={isArchived ? ARCHIVED_REASON : undefined}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 className="mr-2 size-4" />
                  Delete all records…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* Ad-hoc Charts */}
      {charts.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {charts.map((chart) => (
            <ChartCard
              key={chart.id}
              title={`${chart.field} — ${chart.fieldType === "date" ? "monthly trend" : "distribution"}`}
              description={chart.respectFilters ? "Respects active filters" : "All records"}
              filename={`${modelName}-${chart.field}-chart.png`}
              onDismiss={() => removeChart(chart.id)}
            >
              {chart.fieldType === "date" ? (
                <TrendChart data={bucketStatsByMonth(chart.stats)} label={chart.field} />
              ) : (
                <DistributionChart
                  data={toDistribution(chart.stats)}
                  label={chart.field}
                  variant={chart.chartType === "line" ? "bar" : chart.chartType}
                />
              )}
            </ChartCard>
          ))}
        </div>
      )}

      {/* Records Table */}
      <Card className="p-4">
        <div className="space-y-4">
          {/* Table Header with Filters */}
          <div className="flex flex-col gap-3">
            <div className="flex justify-between items-center gap-3">
              <div className="flex items-center gap-2 flex-wrap flex-1">
                <Popover open={filterPanelOpen} onOpenChange={setFilterPanelOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm">
                      <Filter className="size-4 mr-2" />
                      Add Filter
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-96" align="start" aria-label="Add Filter">
                    <div className="space-y-4">
                      <h3 className="font-semibold">Add Filter</h3>
                      
                      {/* Field Selector */}
                      <div className="space-y-2">
                        <Label>Field</Label>
                        <Select value={selectedFilterField} onValueChange={setSelectedFilterField}>
                          <SelectTrigger aria-label="Field">
                            <SelectValue placeholder="Select field to filter" />
                          </SelectTrigger>
                          <SelectContent>
                            {availableFields.map((field) => (
                              <SelectItem key={field.key} value={field.key}>
                                {field.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Filter UI based on field type */}
                      {selectedField && (
                        <>
                          {/* Reference ID Filter — autocomplete over the reference model's records */}
                          {selectedFilterField === "reference_id" && refModel && (
                            <div className="space-y-2">
                              <Label>{refModel.name} record</Label>
                              <ReferenceRecordSelect
                                projectId={projectId}
                                modelName={refModel.name}
                                value={referenceFilterValue}
                                onChange={setReferenceFilterValue}
                                placeholder={`Search ${refModel.name} records...`}
                              />
                            </div>
                          )}

                          {/* Text Field Filter */}
                          {selectedField.type === "text" && selectedFilterField !== "reference_id" && (
                            <div className="space-y-2">
                              <Label>Filter Rule</Label>
                              <Select value={textFilterRule} onValueChange={setTextFilterRule}>
                                <SelectTrigger aria-label="Filter rule">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {Object.entries(stringQueryOperators).map(([value, label]) => (
                                    <SelectItem key={value} value={value}>
                                      {label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <Label>Value</Label>
                              <Input
                                value={textFilterValue}
                                onChange={(e) => setTextFilterValue(e.target.value)}
                                placeholder="Enter filter value"
                              />
                            </div>
                          )}

                          {/* Select Field Filter */}
                          {selectedField.type === "select" && (
                            <div className="space-y-2">
                              <Label>Match</Label>
                              <Select value={selectFilterRule} onValueChange={setSelectFilterRule}>
                                <SelectTrigger aria-label="Match">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {Object.entries(listQueryOperators).map(([value, label]) => (
                                    <SelectItem key={value} value={value}>
                                      {label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <Label>Select Values</Label>
                              {fieldStatsLoading ? (
                                <div className="flex items-center justify-center py-4">
                                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                                </div>
                              ) : (
                                <div className="max-h-64 overflow-y-auto border rounded-md p-2 space-y-2">
                                  {selectChoiceOptions.length === 0 && (
                                    <p className="text-sm text-muted-foreground px-1">No values found</p>
                                  )}
                                  {selectChoiceOptions.map(({ value: choice, count }) => (
                                    <div key={choice} className="flex items-center space-x-2">
                                      <Checkbox
                                        id={`choice-${choice}`}
                                        checked={selectFilterValues.includes(choice)}
                                        onCheckedChange={(checked) => {
                                          if (checked) {
                                            setSelectFilterValues([...selectFilterValues, choice])
                                          } else {
                                            setSelectFilterValues(selectFilterValues.filter((v) => v !== choice))
                                          }
                                        }}
                                      />
                                      <Label htmlFor={`choice-${choice}`} className="cursor-pointer flex-1">
                                        {choice}
                                      </Label>
                                      {count !== undefined && (
                                        <span className="text-xs text-muted-foreground">{count}</span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Number Field Filter */}
                          {selectedField.type === "number" && (
                            <div className="space-y-2">
                              <Label>Filter Rule</Label>
                              <Select value={numberFilterRule} onValueChange={setNumberFilterRule}>
                                <SelectTrigger aria-label="Filter rule">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {Object.entries(numberQueryOperators).map(([value, label]) => (
                                    <SelectItem key={value} value={value}>
                                      {label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <Label>Value</Label>
                              <Input
                                type="number"
                                value={numberFilterValue}
                                onChange={(e) => setNumberFilterValue(e.target.value)}
                                placeholder="Enter number"
                              />
                            </div>
                          )}

                          {/* Date Field Filter */}
                          {selectedField.type === "date" && (
                            <div className="space-y-2">
                              <Label>Date Range</Label>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <Label className="text-xs">Start Date</Label>
                                  <Input
                                    type="date"
                                    aria-label="Start Date"
                                    value={dateFilterStart}
                                    onChange={(e) => setDateFilterStart(e.target.value)}
                                  />
                                </div>
                                <div>
                                  <Label className="text-xs">End Date</Label>
                                  <Input
                                    type="date"
                                    aria-label="End Date"
                                    value={dateFilterEnd}
                                    onChange={(e) => setDateFilterEnd(e.target.value)}
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {/* Action Buttons */}
                      <div className="flex justify-end gap-2 pt-2 border-t">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setFilterPanelOpen(false)
                            resetFilterForm()
                          }}
                        >
                          Cancel
                        </Button>
                        <Button size="sm" onClick={applyFilter} disabled={!selectedFilterField}>
                          Apply
                        </Button>
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={clearAllFilters}
                  disabled={activeFilterChips.length === 0 && !globalSearch}
                >
                  <FilterX className="size-4 mr-2" />
                  Clear Filters
                </Button>

                {/* Active Filter Chips — click to edit, X to remove */}
                {activeFilterChips.map((chip) => (
                  <Badge key={chip.key} variant="secondary" className="gap-1 pr-1">
                    <button
                      type="button"
                      onClick={() => editFilterChip(chip.key)}
                      className="hover:underline max-w-[220px] truncate text-left"
                      aria-label={`Edit filter ${chip.label}`}
                      title="Edit filter"
                    >
                      {chip.label}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFilter(chip.key)}
                      className="hover:bg-background/50 rounded-xs p-0.5"
                      aria-label={`Remove filter ${chip.label}`}
                    >
                      <X className="size-3" aria-hidden />
                    </button>
                  </Badge>
                ))}
              </div>

              {/* Global Search */}
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
                <Input
                  ref={searchInputRef}
                  placeholder="Keyword Search"
                  value={globalSearch}
                  onChange={(e) => {
                    setGlobalSearch(e.target.value)
                  }}
                  className="pl-8"
                  aria-label="Keyword search"
                />
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="border rounded-lg">
            {recordsLoading && records.length === 0 ? (
              <div className="space-y-2 p-4" role="status" aria-label="Loading records">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : records.length === 0 ? (
              loadFailed ? (
                <LoadFailed what="the records" onRetry={fetchRecords} className="m-4" />
              ) : activeFilterChips.length > 0 || globalSearch ? (
                <EmptyState
                  variant="no-results"
                  title="No records match your filters"
                  description="Try adjusting or clearing filters to see more records."
                  primaryAction={{ label: "Clear filters", onClick: clearAllFilters }}
                  className="m-4 border-0 bg-transparent"
                />
              ) : !canEditData ? (
                <EmptyState
                  variant="no-permission"
                  title="No records yet"
                  description="You don't have permission to add records. Ask a project admin or contributor to create the first one."
                  className="m-4 border-0 bg-transparent"
                />
              ) : (
                <EmptyState
                  variant="no-data"
                  title="This model has no records yet"
                  description="Create a record or import a TSV to get started."
                  primaryAction={
                    canCreateOrEdit
                      ? { label: "Add the first record", onClick: openCreateForm }
                      : undefined
                  }
                  secondaryAction={
                    canCreateOrEdit
                      ? { label: "Import TSV", onClick: () => setShowImportSidebar(true) }
                      : undefined
                  }
                  className="m-4 border-0 bg-transparent"
                />
              )
            ) : isPhone ? (
              <EmptyState
                variant="no-results"
                icon={Monitor}
                title="Records table needs a larger screen"
                description="Editing and browsing dense tabular data isn't supported on phones. Open this page on a tablet or desktop."
                className="m-4 border-0 bg-transparent"
              />
            ) : (
              <div
                ref={tableContainerRef}
                aria-busy={recordsLoading}
                className={cn("overflow-auto max-h-[70vh] transition-opacity", recordsLoading && "opacity-60")}
              >
                <table className="w-full caption-bottom text-sm">
                  <TableHeader>
                    <TableRow>
                      {/* Frozen columns: reference id + id-format fields */}
                      {frozenColumns.map((col, index) => (
                        <TableHead
                          key={col.key}
                          className={headerCellClassName(true, index === frozenColumns.length - 1)}
                          style={frozenCellStyle(index)}
                          aria-sort={
                            sortColumn === col.key
                              ? sortOrder === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            onClick={() => handleSort(col.key)}
                            className="flex items-center gap-1 hover:text-foreground"
                            aria-label={`Sort by ${col.label}`}
                          >
                            {col.key === "reference_id" ? (
                              col.label
                            ) : (
                              <FieldLabel fieldKey={col.key} compact />
                            )}
                            <Badge variant="outline" className="ml-1">ID</Badge>
                            {sortColumn === col.key && (
                              sortOrder === "asc" ? <ArrowUp className="size-4" aria-hidden /> : <ArrowDown className="size-4" aria-hidden />
                            )}
                            {sortColumn !== col.key && <ArrowUpDown className="size-4 opacity-50" aria-hidden />}
                          </button>
                        </TableHead>
                      ))}
                      
                      {/* Remaining (non-id) field columns */}
                      {scrollableFields.map((field) => (
                        <TableHead
                          key={field.key}
                          className={headerCellClassName(false, false)}
                          aria-sort={
                            sortColumn === field.key
                              ? sortOrder === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            onClick={() => handleSort(field.key)}
                            className="flex items-center gap-1 hover:text-foreground"
                            aria-label={`Sort by ${humanizeKey(field.key)}`}
                          >
                            <FieldLabel fieldKey={field.key} compact />
                            {sortColumn === field.key && (
                              sortOrder === "asc" ? <ArrowUp className="size-4" aria-hidden /> : <ArrowDown className="size-4" aria-hidden />
                            )}
                            {sortColumn !== field.key && <ArrowUpDown className="size-4 opacity-50" aria-hidden />}
                          </button>
                        </TableHead>
                      ))}
                      
                      {/* Created Column */}
                      <TableHead
                        className={headerCellClassName(false, false)}
                        aria-sort={
                          sortColumn === "created"
                            ? sortOrder === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        <button
                          type="button"
                          onClick={() => handleSort("created")}
                          className="flex items-center gap-1 hover:text-foreground"
                          aria-label="Sort by created date"
                        >
                          Created
                          {sortColumn === "created" && (
                            sortOrder === "asc" ? <ArrowUp className="size-4" aria-hidden /> : <ArrowDown className="size-4" aria-hidden />
                          )}
                          {sortColumn !== "created" && <ArrowUpDown className="size-4 opacity-50" aria-hidden />}
                        </button>
                      </TableHead>
                      
                      {/* Actions Column */}
                      <TableHead className={cn(headerCellClassName(false, false), "text-right")}>
                        <div className="flex items-center justify-end gap-2">
                          <Checkbox
                            checked={allSelected}
                            onCheckedChange={(checked) =>
                              setSelectedIds(checked ? new Set(records.map((r) => r.item_id)) : new Set())
                            }
                            aria-label="Select all records on this page"
                          />
                          Actions
                        </div>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shouldVirtualize && virtualPaddingTop > 0 && (
                      <TableRow className="hover:bg-transparent border-0">
                        <TableCell
                          colSpan={totalColumnCount}
                          style={{ height: virtualPaddingTop, padding: 0, border: 0 }}
                        />
                      </TableRow>
                    )}
                    {(shouldVirtualize
                      ? virtualRows.map((vr) => ({ record: records[vr.index], rowIndex: vr.index }))
                      : records.map((record, rowIndex) => ({ record, rowIndex }))
                    ).map(({ record, rowIndex }) => (
                      <TableRow
                        key={record.item_id}
                        className="group"
                        ref={shouldVirtualize ? rowVirtualizer.measureElement : undefined}
                        data-index={shouldVirtualize ? rowIndex : undefined}
                      >
                        {/* Frozen cells: reference id + id-format fields */}
                        {frozenColumns.map((col, index) => (
                          <TableCell
                            key={col.key}
                            className={frozenCellClassName(index === frozenColumns.length - 1)}
                            style={frozenCellStyle(index)}
                          >
                            {col.key === "reference_id" ? (
                              record.reference_id && (
                                <Button
                                  variant="link"
                                  size="sm"
                                  className="h-auto p-0 text-blue-600"
                                  onClick={() => {
                                    // the keyword search matches the record id, so this lands on the parent record itself
                                    router.push(`/projects/${seg(projectId)}/models/${encodeURIComponent(refModel?.name ?? "")}/records?q=${encodeURIComponent(record.reference_id ?? "")}`)
                                  }}
                                >
                                  <LinkIcon className="size-3 mr-1" />
                                  {record.reference_id}
                                </Button>
                              )
                            ) : Array.isArray(record[col.key]) ? (
                              record[col.key].join(", ")
                            ) : (
                              record[col.key]?.toString() || "-"
                            )}
                          </TableCell>
                        ))}
                        
                        {/* Remaining (non-id) field cells */}
                        {scrollableFields.map((field) => (
                          <TableCell key={field.key}>
                            {field.type === "select" && field.multi
                              ? toMultiValues(record[field.key]).join(", ") || "-"
                              : Array.isArray(record[field.key])
                                ? record[field.key].join(", ")
                                : record[field.key]?.toString() || "-"}
                          </TableCell>
                        ))}
                        
                        {/* Created Cell */}
                        <TableCell className="text-xs text-muted-foreground font-mono">
                          {formatDate(record.created)}
                        </TableCell>
                        
                        {/* Actions Cell */}
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Checkbox
                              checked={selectedIds.has(record.item_id)}
                              onCheckedChange={() => toggleSelected(record.item_id)}
                              aria-label={`Select ${record.item_id}`}
                              className="mr-1"
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSelectedRecord(record)
                                setShowRecordDetails(true)
                              }}
                              aria-label={`View ${record.item_id}`}
                            >
                              <Eye className="size-4" aria-hidden />
                            </Button>
                            <Gated
                              allowed={canEditData}
                              disabledReason={isArchived ? ARCHIVED_REASON : null}
                            >
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditForm(record)}
                                aria-label={`Edit ${record.item_id}`}
                              >
                                <Pencil className="size-4" aria-hidden />
                              </Button>
                            </Gated>
                            <Gated
                              allowed={canEditData}
                              disabledReason={isArchived ? ARCHIVED_REASON : null}
                            >
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void handleDeleteClick(record)}
                                aria-label={`Delete ${record.item_id}`}
                              >
                                <Trash2 className="size-4 text-destructive" aria-hidden />
                              </Button>
                            </Gated>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                    {shouldVirtualize && virtualPaddingBottom > 0 && (
                      <TableRow className="hover:bg-transparent border-0">
                        <TableCell
                          colSpan={totalColumnCount}
                          style={{ height: virtualPaddingBottom, padding: 0, border: 0 }}
                        />
                      </TableRow>
                    )}
                  </TableBody>
                </table>
              </div>
            )}
          </div>

          {/* Pagination */}
          {totalRecords > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Showing {offset + 1} to {Math.min(offset + limit, totalRecords)} of {totalRecords} records
              </p>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Label htmlFor="page-size" className="text-sm text-muted-foreground whitespace-nowrap">
                    Rows per page
                  </Label>
                  <Select value={String(limit)} onValueChange={handlePageSizeChange}>
                    <SelectTrigger id="page-size" className="w-20">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAGE_SIZE_OPTIONS.map((size) => (
                        <SelectItem key={size} value={String(size)}>
                          {size}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOffset(Math.max(0, offset - limit))}
                    disabled={offset === 0}
                  >
                    Previous
                  </Button>
                  <div className="flex items-center gap-1 text-sm text-muted-foreground whitespace-nowrap">
                    <span>Page</span>
                    <Input
                      type="number"
                      aria-label="Page number"
                      min={1}
                      max={totalPages}
                      value={pageInput}
                      onChange={(e) => setPageInput(e.target.value)}
                      onBlur={handleJumpToPage}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleJumpToPage()
                      }}
                      className="w-16 h-8 text-center"
                    />
                    <span>of {totalPages}</span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOffset(offset + limit)}
                    disabled={offset + limit >= totalRecords}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Record Details Sidebar */}
      <Sheet open={showRecordDetails} onOpenChange={setShowRecordDetails}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Record Details</SheetTitle>
          </SheetHeader>
          {selectedRecord && (
            <div className="space-y-4 mt-4">
              {/* Reference ID */}
              {selectedRecord.reference_id && refModel && (
                <div>
                  <Label className="text-sm font-semibold">{refModel.name} (Reference)</Label>
                  <p className="text-sm mt-1">{selectedRecord.reference_id}</p>
                </div>
              )}
              
              {/* Fields */}
              {currentModel.fields.map((field) => (
                <div key={field.key}>
                  <Label className="text-sm font-semibold">{field.key}</Label>
                  <p className="text-sm mt-1">
                    {field.type === "select" && field.multi
                      ? toMultiValues(selectedRecord[field.key]).join(", ") || "-"
                      : Array.isArray(selectedRecord[field.key])
                        ? selectedRecord[field.key].join(", ")
                        : selectedRecord[field.key]?.toString() || "-"}
                  </p>
                </div>
              ))}
              
              {/* Created */}
              {selectedRecord.created && (
                <div>
                  <Label className="text-sm font-semibold">Created</Label>
                  <p className="text-sm mt-1 font-mono">{formatDate(selectedRecord.created)}</p>
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Record Create/Edit Form */}
      <RecordFormSheet
        open={showRecordForm}
        onOpenChange={setShowRecordForm}
        projectId={projectId}
        modelName={modelName}
        currentModel={currentModel}
        refModel={refModel}
        mode={editingRecord ? "edit" : "create"}
        record={editingRecord}
        onSuccess={refreshAfterMutation}
      />

      {/* Import Sidebar */}
      <TsvImportSheet
        open={showImportSidebar}
        onOpenChange={setShowImportSidebar}
        projectId={projectId}
        modelName={modelName}
        currentModel={currentModel}
        refModel={refModel}
        onSuccess={refreshAfterMutation}
      />

      {/* Export Modal */}
      <TsvExportModal
        open={showExportModal}
        onOpenChange={setShowExportModal}
        projectId={projectId}
        modelName={modelName}
        currentModel={currentModel}
        allModels={schema?.models || []}
        activeFilters={filterParams}
      />

      {/* Edit Mode Modal */}
      {currentModel && (
        <RecordsEditModal
          open={showEditModal}
          onClose={() => setShowEditModal(false)}
          projectId={projectId}
          modelName={modelName}
          currentModel={currentModel}
          refModel={refModel}
          childModels={childModels}
          onRecordsChange={refreshAfterMutation}
        />
      )}

      {/* Record Delete Confirmation (Level 1 / 2) */}
      {recordToDelete && (
        <RecordDeleteModal
          open={deleteDialogOpen}
          onOpenChange={(open) => {
            setDeleteDialogOpen(open)
            if (!open) setRecordToDelete(null)
          }}
          recordId={recordToDelete.item_id}
          modelName={modelName}
          relatedCount={relatedCount}
          childModelNames={childModels.map((m) => m.name)}
          onConfirm={handleConfirmDelete}
        />
      )}

      {/* Bulk Delete-All Confirmation (Level 3) */}
      <SelectedDeleteModal
        open={selectedDeleteOpen}
        onOpenChange={setSelectedDeleteOpen}
        modelName={modelName}
        count={selectedIds.size}
        childModelNames={childModels.map((m) => m.name)}
        onConfirm={handleConfirmSelectedDelete}
      />
      <BulkDeleteRecordsModal
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        projectId={projectId}
        projectName={project?.name}
        modelName={modelName}
        recordCount={totalUnfiltered}
        childModelNames={childModels.map((m) => m.name)}
        onConfirm={handleConfirmBulkDelete}
      />

      {/* Ad-hoc Chart Builder */}
      <ChartCreationModal
        open={showChartModal}
        onOpenChange={setShowChartModal}
        projectId={projectId}
        modelName={modelName}
        fields={chartableFields}
        filterParams={filterParams}
        hasActiveFilters={hasActiveFilters}
        onCreate={addChart}
      />
    </div>
  )
}
