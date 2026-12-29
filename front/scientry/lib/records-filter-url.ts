import { splitFieldOperator } from "@/lib/filter-operators"

export interface FilterState {
  operator: string
  value: unknown
}

/** Query keys reserved for pagination/sort/search/deep-links — not field filters. */
export const RECORDS_URL_RESERVED = new Set([
  "q",
  "sort_column",
  "sort_order",
  "limit",
  "offset",
  "action",
])

export interface RecordsUrlState {
  globalSearch: string
  activeFilters: Record<string, FilterState>
  sortColumn: string | null
  sortOrder: "asc" | "desc" | null
  limit: number
  offset: number
}

/**
 * Parse shareable records-page search params into UI filter state.
 * Field filters use the same `field__operator=value` convention as the API.
 */
export function parseRecordsSearchParams(sp: URLSearchParams): RecordsUrlState {
  const globalSearch = sp.get("q") || ""
  const sortColumn = sp.get("sort_column")
  const sortOrderRaw = sp.get("sort_order")
  const sortOrder =
    sortOrderRaw === "asc" || sortOrderRaw === "desc" ? sortOrderRaw : null
  const limitRaw = Number(sp.get("limit"))
  const offsetRaw = Number(sp.get("offset"))
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : 50
  const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? offsetRaw : 0

  const activeFilters: Record<string, FilterState> = {}
  const rangeAcc: Record<string, { gte?: string; lte?: string }> = {}

  sp.forEach((value, key) => {
    if (RECORDS_URL_RESERVED.has(key)) return
    if (!value) return

    if (key === "reference_id") {
      activeFilters.reference_id = { operator: "exact", value }
      return
    }

    const split = splitFieldOperator(key)
    if (!split) return

    const { field, operator } = split

    if (operator === "gte" || operator === "lte") {
      const bucket = rangeAcc[field] || {}
      bucket[operator] = value
      rangeAcc[field] = bucket
      return
    }

    if (operator === "in" || operator === "nin" || operator === "all") {
      activeFilters[field] = {
        operator,
        value: value.split(",").map((part) => part.trim()).filter(Boolean),
      }
      return
    }

    activeFilters[field] = { operator, value }
  })

  for (const [field, range] of Object.entries(rangeAcc)) {
    if (range.gte && range.lte) {
      activeFilters[field] = { operator: "range", value: { gte: range.gte, lte: range.lte } }
    } else if (range.gte) {
      activeFilters[field] = { operator: "gte", value: range.gte }
    } else if (range.lte) {
      activeFilters[field] = { operator: "lte", value: range.lte }
    }
  }

  return {
    globalSearch,
    activeFilters,
    sortColumn,
    sortOrder: sortColumn ? sortOrder : null,
    limit,
    offset,
  }
}

/** The ends of a date filter. One with a single end looks like the rule of a number in the address. */
export function dateRange({ operator, value }: FilterState): { gte?: string; lte?: string } {
  return isRangeValue(value) ? value : { [operator]: String(value) }
}

/** Build API/query params from active filter UI state (no pagination/sort). */
export function filtersToApiParams(
  activeFilters: Record<string, FilterState>
): Record<string, string> {
  const params: Record<string, string> = {}

  Object.entries(activeFilters).forEach(([key, filter]) => {
    if (key === "reference_id") {
      params.reference_id = String(filter.value)
      return
    }
    if (filter.operator === "range" && isRangeValue(filter.value)) {
      if (filter.value.gte) params[`${key}__gte`] = filter.value.gte
      if (filter.value.lte) params[`${key}__lte`] = filter.value.lte
      return
    }
    if (
      (filter.operator === "in" ||
        filter.operator === "nin" ||
        filter.operator === "all") &&
      Array.isArray(filter.value)
    ) {
      params[`${key}__${filter.operator}`] = filter.value.join(",")
      return
    }
    params[`${key}__${filter.operator}`] = String(filter.value)
  })

  return params
}

export function buildRecordsSearchParams(state: {
  globalSearch: string
  activeFilters: Record<string, FilterState>
  sortColumn: string | null
  sortOrder: "asc" | "desc" | null
  limit: number
  offset: number
}): URLSearchParams {
  const params = new URLSearchParams()

  if (state.globalSearch) params.set("q", state.globalSearch)

  Object.entries(filtersToApiParams(state.activeFilters)).forEach(([key, value]) => {
    params.set(key, value)
  })

  if (state.sortColumn && state.sortOrder) {
    params.set("sort_column", state.sortColumn)
    params.set("sort_order", state.sortOrder)
  }

  if (state.limit !== 50) params.set("limit", String(state.limit))
  if (state.offset > 0) params.set("offset", String(state.offset))

  return params
}

export function recordsSearchParamsEqual(a: URLSearchParams, b: URLSearchParams): boolean {
  const keys = Array.from(new Set([...a.keys(), ...b.keys()])).sort()
  return keys.every((key) => a.get(key) === b.get(key))
}

function isRangeValue(value: unknown): value is { gte: string; lte: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "gte" in value &&
    "lte" in value &&
    typeof (value as { gte: unknown }).gte === "string" &&
    typeof (value as { lte: unknown }).lte === "string"
  )
}
