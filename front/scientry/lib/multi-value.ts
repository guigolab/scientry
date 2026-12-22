/**
 * Multi-select values are arrays when written by the record form, but TSV import stores the raw
 * cell ("a,b"). Normalise either shape to a list; anything else (null, number) reads as empty.
 */
export function toMultiValues(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v).trim()).filter(Boolean)
  if (typeof raw === "string") return raw.split(",").map((v) => v.trim()).filter(Boolean)
  return []
}
