import type { ResearchFilter, ResearchModel } from "@/types"

/** Mirrors `project-spec.json` (filter.type enum). */
export const ATTRIBUTE_TYPES = ["text", "number", "date", "select"] as const

/** Mirrors `server/helpers/schema.py::RESERVED_MODEL_KEYS` (exact case; `id` is additionally matched case-insensitively). */
export const RESERVED_KEYS = [
  "project_id", "model_name", "item_id", "created_by", "created", "id", "pk", "_id", "_cls",
  "reference_id", "save", "update", "modify", "delete", "reload", "validate", "clean", "to_mongo",
  "to_json", "self", "slice",
  "_data", "_fields", "_meta",
] as const

const URL_UNSAFE_NAME = /[/\\?#%\u0000-\u001f\u007f]/
const MAX_NAME_LENGTH = 128
/** Extra characters a model name cannot have ('.' separates TSV column paths, ',' field lists). */
export const MODEL_NAME_FORBIDDEN = ".,$"

/**
 * Mirrors `server/helpers/schema.py::name_error`: why a project/model name cannot be used (undefined if it can).
 * Only for new or changed names; names already stored keep working.
 */
export function nameError(label: string, value: string, extraForbidden = ""): string | undefined {
  if (!value.trim()) return `${label} is mandatory`
  if (value !== value.trim()) return `${label} cannot start or end with a space`
  if (value.length > MAX_NAME_LENGTH) return `${label} cannot be longer than ${MAX_NAME_LENGTH} characters`
  if (URL_UNSAFE_NAME.test(value) || [...extraForbidden].some((c) => value.includes(c))) {
    return `${label} cannot contain ${["/", "\\", "?", "#", "%", ...extraForbidden].join(" ")} or control characters`
  }
  return undefined
}

export interface FieldErrors {
  key?: string
  /** Non-blocking: a legacy key that would be rejected on a new attribute. */
  keyWarning?: string
  type?: string
  choices?: string
  regex?: string
}

export interface ModelErrors {
  name?: string
  reference?: string
  idFormat?: string
  noFields?: boolean
  fields: FieldErrors[]
  /** Flat list of every message, for the summary panel. Empty means valid. */
  summary: string[]
}

/** One option per line; trims and drops blanks. Used on blur/submit, never per keystroke. */
export function normalizeChoices(choices: string[] | undefined): string[] {
  return (choices ?? []).map((c) => c.trim()).filter(Boolean)
}

/** True when following `reference_model` links from `start` reaches `target`. */
export function referenceReaches(start: string | undefined, target: string, models: ResearchModel[]): boolean {
  const refs = new Map(models.map((m) => [m.name, m.reference_model]))
  const seen = new Set<string>()
  let current = start
  while (current && !seen.has(current)) {
    if (current === target) return true
    seen.add(current)
    current = refs.get(current)
  }
  return false
}

export function regexError(source: string | undefined): string | undefined {
  if (!source) return undefined
  try {
    new RegExp(source)
    return undefined
  } catch {
    // shortcut: JS RegExp approximates Python `re`; the server's 400 stays authoritative
    return "Invalid regular expression"
  }
}

function fieldErrors(
  f: ResearchFilter,
  trimmedKey: string,
  count: number,
  reserved: Set<string>,
  legacy: Set<string>
): FieldErrors {
  const e: FieldErrors = {}
  const lowerId = trimmedKey.toLowerCase() === "id" // never exempt, even for stored keys
  const badName = reserved.has(trimmedKey) || lowerId
    ? `"${trimmedKey}" is a reserved name`
    : /^[$_]|[.,]|__|^\d+$/.test(trimmedKey)
      ? "Name cannot start with $ or _, contain a dot, a comma or __, or be only digits"
      : undefined
  if (!trimmedKey) e.key = "Name is required"
  // Keys already stored on this model stay editable (production data); only new/renamed keys are checked.
  else if (badName && !lowerId && legacy.has(trimmedKey)) e.keyWarning = `${badName} (kept because it already exists on this model)`
  else if (badName) e.key = badName
  else if (count > 1) e.key = `"${trimmedKey}" is used more than once`
  if (!(ATTRIBUTE_TYPES as readonly string[]).includes(f.type)) e.type = "Unknown attribute type"
  if (f.type === "select") {
    const choices = normalizeChoices(f.choices)
    if (choices.length === 0) e.choices = "Add at least one option"
    else if (choices.some((c) => c.includes(","))) e.choices = "Options cannot contain commas"
  } else {
    e.regex = regexError(f.regex)
  }
  return e
}

/** Attributes of the identifier with several values: the form and a file write them differently, that makes two ids. */
const severalInId = (model: ResearchModel): string[] =>
  model.fields.filter((f) => f.type === "select" && f.multi && model.id_format.includes(f.key)).map((f) => f.key)

/**
 * Client-side mirror of the server's model rules (server is authoritative).
 * `originalName` is the stored name when editing, used for the uniqueness and cycle checks.
 */
export function validateModel(model: ResearchModel, existingModels: ResearchModel[], originalName?: string): ModelErrors {
  const out: ModelErrors = { fields: [], summary: [] }
  const name = model.name.trim()
  const others = existingModels.filter((m) => m.name !== originalName)

  if (name.length < 3) out.name = "Model name must be at least 3 characters"
  else if (name !== originalName && nameError("Model name", name, MODEL_NAME_FORBIDDEN)) out.name = nameError("Model name", name, MODEL_NAME_FORBIDDEN)
  else if (others.some((m) => m.name === name)) out.name = "This model name already exists in this project"

  const parent = model.reference_model
  if (parent) {
    const self = originalName ?? name
    if (parent === self || parent === name) out.reference = "A model cannot reference itself"
    else if (referenceReaches(parent, self, existingModels)) out.reference = `"${parent}" already depends on this model (circular reference)`
  }

  const keys = model.fields.map((f) => (f.key ?? "").trim())
  const reserved = new Set<string>(RESERVED_KEYS)
  const stored = originalName ? existingModels.find((m) => m.name === originalName) : undefined
  const legacy = new Set((stored?.fields ?? []).map((f) => (f.key ?? "").trim()))
  model.fields.forEach((f, i) => {
    const e = fieldErrors(f, keys[i], keys.filter((k) => k === keys[i]).length, reserved, legacy)
    // duplicates still block even for legacy keys
    if (!e.key && keys[i] && keys.filter((k) => k === keys[i]).length > 1) e.key = `"${keys[i]}" is used more than once`
    // Stored values move with a renamed attribute: they must not end up among those of another stored one.
    const from = f.storedKey?.trim()
    const taken = from ? from !== keys[i] && legacy.has(keys[i]) : model.fields.some((o) => o.storedKey?.trim() === keys[i])
    if (!e.key && taken) e.key = `"${keys[i]}" still belongs to a stored attribute: save its new name or its removal first`
    out.fields.push(e)
  })

  if (model.fields.length === 0) out.noFields = true
  const known = new Set(keys.filter(Boolean))
  const unknown = model.id_format.map((k) => k.trim()).filter((k) => k && !known.has(k))
  const several = severalInId(model).filter((key) => !stored || !severalInId(stored).includes(key))
  if (model.id_format.length === 0) out.idFormat = "Select at least one attribute for the identifier"
  else if (unknown.length) out.idFormat = `Identifier uses unknown attribute(s): ${unknown.join(", ")}`
  else if (several.length) out.idFormat = `The identifier cannot use an attribute with several values: ${several.join(", ")}`

  if (out.name) out.summary.push(out.name)
  if (out.reference) out.summary.push(out.reference)
  if (out.noFields) out.summary.push("Add at least one attribute")
  out.fields.forEach((e, i) =>
    Object.entries(e).forEach(([k, msg]) => k !== "keyWarning" && msg && out.summary.push(`Attribute ${i + 1}: ${msg}`))
  )
  if (out.idFormat) out.summary.push(out.idFormat)
  return out
}

/** Normalised copy sent to the API: trimmed name/keys/id_format, clean choices, no UI-only flags. */
export function cleanModelForSave(model: ResearchModel): ResearchModel {
  const renamed = model.fields.flatMap(({ storedKey, key }) =>
    storedKey && storedKey !== key.trim() ? [[storedKey, key.trim()]] : []
  )
  return {
    ...model,
    ...(renamed.length > 0 ? { renamed_fields: Object.fromEntries(renamed) } : {}),
    name: model.name.trim(),
    id_format: model.id_format.map((k) => k.trim()),
    fields: model.fields.map(({ tsvKey: _tsvKey, storedKey: _storedKey, ...rest }) => ({
      ...rest,
      key: rest.key.trim(),
      choices: rest.type === "select" ? normalizeChoices(rest.choices) : rest.choices,
    })),
  }
}

/** Rename an attribute that is ticked in the identifier: keep `id_format` pointing at it. */
export function renameIdFormatKey(idFormat: string[], from: string, to: string): string[] {
  return from === to ? idFormat : idFormat.map((k) => (k === from ? to : k))
}
