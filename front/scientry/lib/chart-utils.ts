// Client-side aggregation helpers for turning `getModelFieldStats` /
// `getRecordStats` field-distribution responses into chart-ready series.
//
// The stats endpoints (see `stats_service.launch_pipeline` on the backend) group by the raw
// field value and return `{ [stringifiedValue]: count }`. For `date`-type fields the key is a
// Python `str(datetime)` value, e.g. "2024-01-15 10:23:45.123000" — one entry per distinct
// timestamp, not pre-aggregated by month. We bucket those into calendar months here.

import { saveBlob } from "@/lib/api"

export interface MonthlyPoint {
  month: string // "YYYY-MM"
  label: string // "Jan 2024"
  count: number
}

export interface DistributionPoint {
  name: string
  value: number
}

const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]

function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-")
  const monthIndex = Number(month) - 1
  return `${MONTH_LABELS[monthIndex] ?? month} ${year}`
}

/**
 * Buckets a raw field-distribution response (date-valued keys) into chronologically sorted
 * monthly counts, filling any gap months between the first and last observed month with zero.
 */
export function bucketStatsByMonth(stats: Record<string, number>): MonthlyPoint[] {
  const monthly: Record<string, number> = {}

  Object.entries(stats).forEach(([key, count]) => {
    if (!key.includes("-")) return // skip "No Entry" / non-date keys
    const datePart = key.split(" ")[0] // strip time-of-day, keep "YYYY-MM-DD"
    const [year, month] = datePart.split("-")
    if (!year || !month) return
    const monthKey = `${year}-${month.padStart(2, "0")}` // a date in a record id may have no zeros
    monthly[monthKey] = (monthly[monthKey] || 0) + count
  })

  const monthKeys = Object.keys(monthly).sort()
  if (monthKeys.length === 0) return []

  // Fill gap months with zero so the line doesn't lie about continuity.
  const filled: MonthlyPoint[] = []
  const [startYear, startMonth] = monthKeys[0].split("-").map(Number)
  const [endYear, endMonth] = monthKeys[monthKeys.length - 1].split("-").map(Number)

  let year = startYear
  let month = startMonth
  while (year < endYear || (year === endYear && month <= endMonth)) {
    const key = `${year}-${String(month).padStart(2, "0")}`
    filled.push({ month: key, label: monthLabel(key), count: monthly[key] || 0 })
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }

  return filled
}

/** Turns a raw field-distribution response into a sorted (descending) list for bar/pie charts. */
export function toDistribution(stats: Record<string, number>): DistributionPoint[] {
  return Object.entries(stats)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
}

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
]

/** Renders a DOM node (e.g. a chart card) to a PNG and triggers a browser download. */
export async function exportNodeAsPng(node: HTMLElement, filename: string): Promise<void> {
  const { toBlob } = await import("html-to-image")
  const image = await toBlob(node, {
    backgroundColor: getComputedStyle(document.documentElement).getPropertyValue("--background") || "#ffffff",
    pixelRatio: 2,
  })
  if (!image) throw new Error("The chart could not be turned into an image")
  saveBlob(image, filename)
}
