"use client"

import { toMultiValues } from "@/lib/multi-value"
import { useEffect, useMemo, useState } from "react"
import { useForm, Controller, useWatch, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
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
import type { ResearchModel, ResearchFilter, ResearchRecord } from "@/types"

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

type FormValues = Record<string, string | string[]>

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Builds a per-field zod validator that mirrors the backend's
 * `helpers/filter.evaluate_model_fields` + `validate_required_fields` semantics, so the client
 * error surfaces the same conditions the server would otherwise reject with a 400.
 */
function fieldZodSchema(field: ResearchFilter): z.ZodTypeAny {
  const isMulti = field.type === "select" && field.multi
  const base = isMulti ? z.array(z.string()) : z.string()

  return base.superRefine((value, ctx) => {
    const isEmpty = isMulti ? (value as string[]).length === 0 : !value
    if (field.required && isEmpty) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "This field is required" })
      return
    }
    if (isEmpty) return

    const values = isMulti ? (value as string[]) : [value as string]

    if (field.type === "number") {
      const invalid = values.filter((v) => v.trim() === "" || Number.isNaN(Number(v)))
      if (invalid.length > 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${invalid[0]} is not a valid number` })
        return
      }
    }

    if (field.type === "date") {
      const invalid = values.filter((v) => !ISO_DATE_RE.test(v) || Number.isNaN(new Date(v).getTime()))
      if (invalid.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Must be a valid date in ISO 8601 format: YYYY-MM-DD",
        })
        return
      }
    }

    if (field.type === "select" && field.choices && field.choices.length > 0) {
      const invalid = values.filter((v) => !field.choices!.includes(v))
      if (invalid.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${invalid.join(", ")} not in allowed choices`,
        })
        return
      }
    }

    if (field.type !== "select" && field.regex) {
      let pattern: RegExp
      try {
        pattern = new RegExp(field.type === "number" ? `^(?:${field.regex})$` : field.regex)
      } catch {
        return
      }
      const invalid = values.filter((v) => !pattern.test(v))
      if (invalid.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `"${invalid[0]}" does not match required pattern ${field.regex}`,
        })
      }
    }
  })
}

function buildRecordSchema(model: ResearchModel, hasReference: boolean) {
  const shape: Record<string, z.ZodTypeAny> = {}
  if (hasReference) {
    shape.reference_id = z.string().superRefine((value, ctx) => {
      if (!value) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Reference record is required" })
      }
    })
  }
  model.fields.forEach((field) => {
    shape[field.key] = fieldZodSchema(field)
  })
  return z.object(shape)
}

function buildDefaultValues(
  model: ResearchModel,
  hasReference: boolean,
  record?: ResearchRecord | null
): FormValues {
  const defaults: FormValues = {}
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
function previewItemId(model: ResearchModel, values: FormValues): string {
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

  const schema = useMemo(
    () => buildRecordSchema(currentModel, hasReference),
    [currentModel, hasReference]
  )

  const form = useForm<FormValues>({
    resolver: zodResolver(schema) as unknown as Resolver<FormValues>,
    defaultValues: buildDefaultValues(currentModel, hasReference, mode === "edit" ? record : null),
  })

  useEffect(() => {
    if (open) {
      form.reset(buildDefaultValues(currentModel, hasReference, mode === "edit" ? record : null))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, currentModel, hasReference, mode, record])

  const watchedValues = useWatch({ control: form.control }) as FormValues
  const idPreview = useMemo(
    () => previewItemId(currentModel, watchedValues || {}),
    [currentModel, watchedValues]
  )

  const handleClose = () => {
    if (submitting) return
    onOpenChange(false)
  }

  const onSubmit = async (values: FormValues) => {
    const payload: Record<string, unknown> = {}

    Object.entries(values).forEach(([key, rawValue]) => {
      if (lockIdFields && isIdField(key)) return

      const field = currentModel.fields.find((f) => f.key === key)
      // When editing, a cleared field must be sent (empty list / null) or the old value stays
      // in the database; on create, empty fields are simply omitted.
      const isEditing = mode === "edit"
      if (Array.isArray(rawValue)) {
        if (rawValue.length === 0) {
          if (isEditing) payload[key] = []
          return
        }
        payload[key] = field?.type === "number" ? rawValue.map(Number) : rawValue
      } else {
        if (rawValue === "" || rawValue === undefined) {
          if (isEditing) payload[key] = null
          return
        }
        payload[key] = field?.type === "number" ? Number(rawValue) : rawValue
      }
    })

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

  const errors = form.formState.errors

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

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void form.handleSubmit(onSubmit)(e)
          }}
          className="flex flex-col gap-6 mt-6"
        >
          {hasReference && refModel && (
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                {refModel.name} (Reference)
                <span className="text-destructive">*</span>
                <Badge variant="outline" className="text-xs">
                  ID
                </Badge>
              </Label>
              <Controller
                control={form.control}
                name="reference_id"
                render={({ field: rhfField }) => (
                  <ReferenceRecordSelect
                    projectId={projectId}
                    modelName={refModel.name}
                    value={rhfField.value as string}
                    onChange={(value) => rhfField.onChange(value ?? "")}
                    disabled={lockIdFields}
                    placeholder={`Search ${refModel.name} records...`}
                  />
                )}
              />
              {errors.reference_id && (
                <p className="text-sm text-destructive">{errors.reference_id.message as string}</p>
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
            const fieldError = errors[field.key]

            return (
              <div key={field.key} className="space-y-2">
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

                {field.type === "select" && field.multi ? (
                  <Controller
                    control={form.control}
                    name={field.key}
                    render={({ field: rhfField }) => (
                      <div className="grid grid-cols-2 gap-2 rounded-md border p-3">
                        {(field.choices || []).map((choice) => {
                          const current = (rhfField.value as string[]) || []
                          const checked = current.includes(choice)
                          return (
                            <label key={choice} className="flex items-center gap-2 text-sm">
                              <Checkbox
                                checked={checked}
                                disabled={disabled}
                                onCheckedChange={(next) => {
                                  rhfField.onChange(
                                    next
                                      ? [...current, choice]
                                      : current.filter((c) => c !== choice)
                                  )
                                }}
                              />
                              {choice}
                            </label>
                          )
                        })}
                        {(!field.choices || field.choices.length === 0) && (
                          <p className="text-sm text-muted-foreground col-span-2">
                            No options configured
                          </p>
                        )}
                      </div>
                    )}
                  />
                ) : field.type === "select" ? (
                  <Controller
                    control={form.control}
                    name={field.key}
                    render={({ field: rhfField }) => (
                      <Select
                        value={(rhfField.value as string) || undefined}
                        onValueChange={rhfField.onChange}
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
                    )}
                  />
                ) : field.type === "date" ? (
                  <Input
                    id={field.key}
                    type="date"
                    disabled={disabled}
                    {...form.register(field.key)}
                  />
                ) : field.type === "number" ? (
                  <Input
                    id={field.key}
                    type="number"
                    step="any"
                    disabled={disabled}
                    {...form.register(field.key)}
                  />
                ) : (
                  <Input
                    id={field.key}
                    type="text"
                    disabled={disabled}
                    {...form.register(field.key)}
                  />
                )}

                {fieldError && (
                  <p className="text-sm text-destructive">{fieldError.message as string}</p>
                )}
              </div>
            )
          })}

          <SheetFooter className="mt-auto border-t pt-4">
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
