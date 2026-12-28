// TSV parsing/generation utilities — port of client/src/composables/tsvUtils.ts.

const HEADER_SLICE_BYTES = 64 * 1024

/** Reads just the header row of a TSV file without loading it through the parser. */
export function readTsvHeader(file: File): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = (event) => {
      const text = event.target?.result
      if (typeof text !== "string") {
        reject(new Error("File reading error"))
        return
      }

      const lines = text.split("\n")
      if (lines.length === 0) {
        reject(new Error("Empty file"))
        return
      }

      const header = lines[0]
        .replace(/\r$/, "")
        .split("\t")
        .map((h) => h.trim())
      resolve(header)
    }

    reader.onerror = () => reject(new Error("File reading error"))
    // Only the header line is needed; do not load a multi-GB file into memory.
    reader.readAsText(file.slice(0, HEADER_SLICE_BYTES))
  })
}

/**
 * Auto-matches model field keys to TSV columns: exact (case-insensitive) match first, then
 * case-insensitive partial (substring, either direction) match — mirrors the Vue import wizard's
 * `matchAndRemove`. Each TSV column is consumed by at most one field.
 */
export function autoMatchColumns(
  fieldKeys: string[],
  tsvColumns: string[]
): Record<string, string | null> {
  const result: Record<string, string | null> = {}
  const remaining = new Map<string, string>()
  for (const column of tsvColumns) {
    remaining.set(column.toLowerCase(), column)
  }

  for (const key of fieldKeys) {
    const keyLower = key.toLowerCase()
    if (remaining.has(keyLower)) {
      result[key] = remaining.get(keyLower) ?? null
      remaining.delete(keyLower)
    } else {
      result[key] = null
    }
  }

  for (const key of fieldKeys) {
    if (result[key] !== null) continue
    const keyLower = key.toLowerCase()
    for (const [columnLower, columnOriginal] of Array.from(remaining.entries())) {
      if (columnLower.includes(keyLower) || keyLower.includes(columnLower)) {
        result[key] = columnOriginal
        remaining.delete(columnLower)
        break
      }
    }
  }

  return result
}

export interface HeaderAnalysis {
  /** Usable columns: non-blank, first occurrence only (what the mapping selects may offer). */
  columns: string[]
  /** 1-based positions of blank header cells (ignored on import). */
  blankPositions: number[]
  /** Header names that occur more than once (ambiguous to map, so the import is blocked). */
  duplicates: string[]
}

/** Blank/duplicate header cells would break `<SelectItem value="">` and make mapping ambiguous. */
export function analyzeHeader(headers: string[]): HeaderAnalysis {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  const blankPositions: number[] = []
  headers.forEach((h, i) => {
    if (!h.trim()) blankPositions.push(i + 1)
    else if (seen.has(h)) duplicates.add(h)
    seen.add(h)
  })
  return { columns: headers.filter((h) => h.trim()).filter((h, i, a) => a.indexOf(h) === i), blankPositions, duplicates: [...duplicates] }
}

const MAX_DISTINCT_OPTIONS = 200

/**
 * Distinct values of one TSV column, in order of first appearance, for the options of a select attribute.
 * `multi`: cells hold comma-separated values. A value cannot contain a comma (the model rules refuse it),
 * so single-select cells with one are reported in `withComma`. `tooMany`: more than MAX_DISTINCT_OPTIONS
 * distinct values, which is a free-text column and not a list of options.
 */
export function distinctColumnValues(
  text: string,
  column: string,
  multi: boolean
): { values: string[]; withComma: number; tooMany: boolean; missing: boolean } {
  const lines = text.split(/\r?\n/)
  const index = lines[0].split("\t").map((h) => h.trim()).indexOf(column)
  if (index < 0) return { values: [], withComma: 0, tooMany: false, missing: true }
  const seen = new Set<string>()
  let withComma = 0
  for (const line of lines.slice(1)) {
    const cell = (line.split("\t")[index] ?? "").trim()
    if (!cell) continue
    if (multi) cell.split(",").map((v) => v.trim()).filter(Boolean).forEach((v) => seen.add(v))
    else if (cell.includes(",")) withComma++
    else seen.add(cell)
    if (seen.size > MAX_DISTINCT_OPTIONS) return { values: [], withComma, tooMany: true, missing: false }
  }
  return { values: [...seen], withComma, tooMany: false, missing: false }
}
