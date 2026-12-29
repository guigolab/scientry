const HEADER_SLICE_BYTES = 64 * 1024

/** Cells of one TSV line, without the quotes a spreadsheet may put around them (as the server's csv reader does). */
export function tsvCells(line: string): string[] {
  // each cell with the tab in front of it; a cell in quotes may hold tabs of its own
  return [...("\t" + line.replace(/\r$/, "")).matchAll(/\t("(?:[^"]|"")*"(?=\t|$)|[^\t]*)/g)]
    .map(([, cell]) => cell.replace(/^"([\s\S]*)"$/, (_, inner: string) => inner.replace(/""/g, '"')).trim())
}

/** Cells of a data line, without the ' that our export puts before a text a spreadsheet could run as a formula. */
export function tsvValues(line: string): string[] {
  return tsvCells(line).map((cell) => cell.replace(/^'(?='*[=+\-@\t\r][^]*[A-Za-z0-9])/, ""))
}

/** Reads just the header row of a TSV file: it may be too large to load as a whole. */
export async function readTsvHeader(file: File): Promise<string[]> {
  const text = await file.slice(0, HEADER_SLICE_BYTES).text()
  return tsvCells(text.split("\n", 1)[0])
}

/**
 * Finds the TSV column of each model attribute: the exact name first, then the same name written differently
 * ("Sample ID" for `sample_id`). Each column goes to one attribute at most.
 */
export function autoMatchColumns(fieldKeys: string[], tsvColumns: string[]): Record<string, string | null> {
  const result: Record<string, string | null> = {}
  const free = new Set(tsvColumns)
  for (const spelling of [(s: string) => s, (s: string) => s.toLowerCase().replace(/[\s_-]/g, "")]) {
    for (const key of fieldKeys) {
      if (result[key]) continue
      const column = [...free].find((c) => spelling(c) === spelling(key))
      result[key] = column ?? null
      if (column) free.delete(column)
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

/** The numbers in the server's answer to an import ("Created: 5, Skipped: 0, Updated: 2, Repeated: 3"). */
export function parseImportResult(message: string) {
  const match = message.match(/Created: (\d+), Skipped: (\d+), Updated: (\d+)(?:, Repeated: (\d+))?/)
  if (!match) return null
  const [created, skipped, updated, repeated] = match.slice(1).map((n) => Number(n ?? 0))
  return { created, skipped, updated, repeated }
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
  const lines = text.split("\n")
  const index = tsvCells(lines[0]).indexOf(column)
  if (index < 0) return { values: [], withComma: 0, tooMany: false, missing: true }
  const seen = new Set<string>()
  let withComma = 0
  for (const line of lines.slice(1)) {
    const cell = tsvValues(line)[index]
    if (!cell) continue
    if (multi) cell.split(",").map((v) => v.trim()).filter(Boolean).forEach((v) => seen.add(v))
    else if (cell.includes(",")) withComma++
    else seen.add(cell)
    if (seen.size > MAX_DISTINCT_OPTIONS) return { values: [], withComma, tooMany: true, missing: false }
  }
  return { values: [...seen], withComma, tooMany: false, missing: false }
}
