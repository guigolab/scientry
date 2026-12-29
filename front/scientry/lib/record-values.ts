import type { ResearchFilter } from "@/types"

/** What the inputs of a record hold: text, or a list for a multi-select. */
export type RecordValues = Record<string, string | string[]>

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Why the server would refuse `value` (helpers/filter.py, validate_required_fields), or null when it is fine. */
export function fieldError(field: ResearchFilter, value: string | string[]): string | null {
  if (value.length === 0) return field.required ? "This field is required" : null

  if (field.type === "select") {
    const choices = field.choices ?? []
    const invalid = choices.length > 0 ? [value].flat().filter((v) => !choices.includes(v)) : []
    return invalid.length > 0 ? `${invalid.join(", ")} not in allowed choices` : null
  }

  const text = String(value)
  if (field.type === "number" && (text.trim() === "" || Number.isNaN(Number(text)))) {
    return `${text} is not a valid number`
  }
  if (field.type === "date" && (!ISO_DATE_RE.test(text) || Number.isNaN(new Date(text).getTime()))) {
    return "Must be a valid date in ISO 8601 format: YYYY-MM-DD"
  }
  if (!field.regex) return null
  try {
    // like the server: a number has to match as a whole
    const pattern = new RegExp(field.type === "number" ? `^(?:${field.regex})$` : field.regex)
    return pattern.test(text) ? null : `"${text}" does not match required pattern ${field.regex}`
  } catch {
    return null // a Python pattern that JavaScript cannot read: the server decides
  }
}

/**
 * A cleared field is sent as null, or the old value stays in the database. Everything else goes as it was typed: only
 * the server turns text into a number, and only if no digit gets lost ("007" and 20-digit barcodes stay text).
 */
export function payloadValue(value: string | string[]): string | string[] | null {
  return value === "" ? null : value
}

/** The request body for what differs from `initial`: an unchanged field must not overwrite somebody else's change. */
export function changedValues(edits: RecordValues, initial: RecordValues) {
  const payload: Record<string, string | string[] | null> = {}
  for (const [key, value] of Object.entries(edits)) {
    if (JSON.stringify(value) !== JSON.stringify(initial[key])) payload[key] = payloadValue(value)
  }
  return payload
}
