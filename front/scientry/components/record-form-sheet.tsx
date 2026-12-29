"use client"

import { toMultiValues } from "@/lib/multi-value"
import { useEffect, useMemo, useState, type FormEvent } from "react"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Info, Loader2 } from "lucide-react"
import { ReferenceRecordSelect } from "@/components/reference-record-select"
import { FieldLabel } from "@/components/field-label"
import { createRecord, updateRecord } from "@/lib/api"
import { notify } from "@/lib/notify"
import { changedValues, fieldError, type RecordValues } from "@/lib/record-values"
import type { ResearchModel, ResearchRecord } from "@/types"

interface RecordFormSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  modelName: string
  currentModel: ResearchModel
  refModel: ResearchModel | null
  mode: "create" | "edit"
  record?: ResearchRecord | null
  onSuccess: () => void
}

function buildDefaultValues(
  model: ResearchModel,
  hasReference: boolean,
  record?: ResearchRecord | null
): RecordValues {
  const defaults: RecordValues = {}
  if (hasReference) defaults.reference_id = record?.reference_id ?? ""
  model.fields.forEach((field) => {
    const raw = record?.[field.key]
    if (field.type === "select" && field.multi) {
      defaults[field.key] = toMultiValues(raw)
    } else {
      defaults[field.key] = raw !== undefined && raw !== null ? String(raw) : ""
    }
  })
  return defaults
}

/** Client-side preview of `helpers/schema.create_item_id` — advisory only. */
function previewItemId(model: ResearchModel, values: RecordValues): string {
  const localParts = model.id_format
    .map((key) => values[key])
    .filter((v): v is string => typeof v === "string" && v.length > 0)

  const parts: string[] = []
  if (model.inherit_reference_id && values.reference_id) {
    parts.push(String(values.reference_id))
  }
  parts.push(...localParts)
  return parts.join("_")
}

export function RecordFormSheet({
  open,
  onOpenChange,
  projectId,
  modelName,
  currentModel,
  refModel,
  mode,
  record,
  onSuccess,
}: RecordFormSheetProps) {
  const [submitting, setSubmitting] = useState(false)
  const hasReference = Boolean(refModel)
  const isIdField = (key: string) => currentModel.id_format.includes(key)
  const lockIdFields = mode === "edit"

  const initial = useMemo(
    () => buildDefaultValues(currentModel, hasReference, mode === "edit" ? record : null),
    [currentModel, hasReference, mode, record]
  )
  const [edits, setEdits] = useState<RecordValues>({})
  const [submitted, setSubmitted] = useState(false)
  const values = { ...initial, ...edits }
  const setValue = (key: string, value: string | string[]) => setEdits((prev) => ({ ...prev, [key]: value }))

  // Not when only the model was loaded again in the background: that would undo what was typed.
  useEffect(() => {
    if (!open) return
    setEdits({})
    setSubmitted(false)
  }, [open, record])

  const payload = changedValues(edits, initial)

  // An edit is checked only where something changed: an old value that no longer fits must not block another change.
  const errors: Record<string, string> = {}
  if (hasReference && !lockIdFields && !values.reference_id) errors.reference_id = "Reference record is required"
  currentModel.fields.forEach((field) => {
    const error = mode === "edit" && !(field.key in payload) ? null : fieldError(field, values[field.key])
    if (error) errors[field.key] = error
  })
  const idPreview = previewItemId(currentModel, values)

  const handleClose = () => {
    if (submitting) return
    onOpenChange(false)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitted(true)
    const [firstWrong] = Object.keys(errors)
    if (firstWrong) {
      event.currentTarget
        .querySelector<HTMLElement>(`[data-field="${CSS.escape(firstWrong)}"] :is(button, input)`)
        ?.focus()
      return
    }

    if (mode === "edit" && Object.keys(payload).length === 0) {
      onOpenChange(false)
      return
    }

    try {
      setSubmitting(true)
      if (mode === "create") {
        const message = await createRecord(projectId, modelName, payload)
        notify.success(message)
      } else if (record) {
        const message = await updateRecord(projectId, modelName, record.item_id, payload)
        notify.success(message)
      }
      onOpenChange(false)
      onSuccess()
    } catch (error) {
      notify.error(error)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => (!next ? handleClose() : onOpenChange(next))}>
      <SheetContent className="w-full sm:max-w-[560px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>
            {mode === "edit" ? `Edit record: ${record?.item_id}` : `Add record to ${modelName}`}
          </SheetTitle>
          <SheetDescription>
            {mode === "edit"
              ? "Identifier fields are locked after creation."
              : "Fill in the fields below. Required fields are marked with *."}
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-6 mt-6 px-4">
          {refModel && (
            <div data-field="reference_id" className="space-y-2">
              <Label className="flex items-center gap-2">
                {refModel.name} (Reference)
                <span className="text-destructive">*</span>
                <Badge variant="outline" className="text-xs">
                  ID
                </Badge>
              </Label>
              <ReferenceRecordSelect
                projectId={projectId}
                modelName={refModel.name}
                value={values.reference_id as string}
                onChange={(value) => setValue("reference_id", value ?? "")}
                disabled={lockIdFields}
                placeholder={`Search ${refModel.name} records...`}
              />
              {submitted && errors.reference_id && (
                <p className="text-sm text-destructive">{errors.reference_id}</p>
              )}
            </div>
          )}

          {(currentModel.id_format.length > 0 || hasReference) && (
            <div className="rounded-lg border-2 border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3">
              <div className="flex items-center gap-2 text-sm flex-wrap">
                <Info className="size-4 text-emerald-600 shrink-0" />
                <span className="font-semibold">Preview ID:</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400 break-all">
                  {idPreview || "—"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1 pl-6">
                Advisory only — the actual ID is confirmed by the server on save.
              </p>
            </div>
          )}

          {currentModel.fields.map((field) => {
            const idField = isIdField(field.key)
            const disabled = lockIdFields && idField
            const value = values[field.key]

            return (
              <div key={field.key} data-field={field.key} className="space-y-2">
                <Label htmlFor={field.key} className="flex items-center gap-2 flex-wrap">
                  <FieldLabel fieldKey={field.key} />
                  {field.required && <span className="text-destructive">*</span>}
                  {idField && (
                    <Badge variant="outline" className="text-xs">
                      ID
                    </Badge>
                  )}
                </Label>
                {field.description && (
                  <p className="text-xs text-muted-foreground">{field.description}</p>
                )}

                {Array.isArray(value) ? (
                  <div className="grid grid-cols-2 gap-2 rounded-md border p-3">
                    {(field.choices || []).map((choice) => (
                      <label key={choice} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={value.includes(choice)}
                          disabled={disabled}
                          onCheckedChange={(next) =>
                            setValue(field.key, next ? [...value, choice] : value.filter((c) => c !== choice))
                          }
                        />
                        {choice}
                      </label>
                    ))}
                    {(!field.choices || field.choices.length === 0) && (
                      <p className="text-sm text-muted-foreground col-span-2">
                        No options configured
                      </p>
                    )}
                  </div>
                ) : field.type === "select" ? (
                  <Select
                    value={value}
                    onValueChange={(next) => setValue(field.key, next)}
                    disabled={disabled}
                  >
                    <SelectTrigger id={field.key}>
                      <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent>
                      {(field.choices || []).map((choice) => (
                        <SelectItem key={choice} value={choice}>
                          {choice}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id={field.key}
                    // a date input shows nothing for 2024-1-5, and the mouse wheel changes a number input
                    type={disabled || field.type === "number" ? "text" : field.type}
                    disabled={disabled}
                    value={value}
                    onChange={(e) => setValue(field.key, e.target.value)}
                  />
                )}

                {submitted && errors[field.key] && (
                  <p className="text-sm text-destructive">{errors[field.key]}</p>
                )}
              </div>
            )
          })}

          <SheetFooter className="mt-auto border-t px-0 pt-4">
            <Button type="button" variant="outline" onClick={handleClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Saving...
                </>
              ) : mode === "edit" ? (
                "Save changes"
              ) : (
                "Create record"
              )}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
