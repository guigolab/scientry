"use client"

import { useState, useEffect, useMemo, useRef } from "react"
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
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Plus, Trash2, Info, AlertTriangle, Loader2, Shield, Monitor } from "lucide-react"
import type { ResearchModel, ResearchFilter } from "@/types"
import { getRelatedModelsRecordCount } from "@/lib/api"
import { distinctColumnValues, readTsvHeader } from "@/lib/tsv-utils"
import { notify } from "@/lib/notify"
import { useModelFormStore } from "@/stores/model-form-store"
import { useIsMobile } from "@/hooks/use-mobile"
import { EmptyState } from "@/components/empty-state"
import {
  cleanModelForSave,
  normalizeChoices,
  referenceReaches,
  renameIdFormatKey,
  validateModel,
} from "@/lib/model-validation"

const initAttribute: ResearchFilter = {
  type: "text",
  description: "",
  choices: [],
  key: "",
  required: false,
}

const TYPE_HELP: Record<ResearchFilter["type"], string> = {
  text: "Free text. Optionally checked against a regular expression.",
  number: "Whole or decimal numbers; they can be filtered by range and charted.",
  date: "A calendar date. Imported values must be YYYY-MM-DD.",
  select: "Pick from a fixed list of options (one or several). Options cannot contain commas.",
}

const initModel: ResearchModel = {
  name: "",
  description: "",
  fields: [],
  id_format: [],
}

export function ModelFormSidebar() {
  const {
    isOpen,
    model,
    existingModels,
    formMode,
    projectId,
    hasDataLinked,
    recordCount,
    onSaveCallback,
    close,
    toggleOverride,
  } = useModelFormStore()
  const isPhone = useIsMobile()

  const [formData, setFormData] = useState<ResearchModel>(model || { ...initModel })
  const [submitting, setSubmitting] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [relatedCounts, setRelatedCounts] = useState<Record<string, number>>({})
  const [relatedLoading, setRelatedLoading] = useState(false)

  const isControlledMode = formMode === "standalone-edit-controlled"
  const isOverrideMode = formMode === "standalone-edit-override"
  const showModeToggle = Boolean(model) && hasDataLinked
  const showOverrideBanner = isOverrideMode && hasDataLinked

  useEffect(() => {
    if (model) {
      setFormData({ ...model })
    } else {
      setFormData({ ...initModel })
    }
    setSubmitting(false)
  }, [model, isOpen])

  // Lazy-load related model record counts when entering override mode
  useEffect(() => {
    if (!showOverrideBanner || !projectId || !model?.name) {
      setRelatedCounts({})
      return
    }

    let cancelled = false
    setRelatedLoading(true)
    getRelatedModelsRecordCount(projectId, model.name)
      .then((counts) => {
        if (!cancelled) setRelatedCounts(counts)
      })
      .catch(() => {
        if (!cancelled) setRelatedCounts({})
      })
      .finally(() => {
        if (!cancelled) setRelatedLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [showOverrideBanner, projectId, model?.name])

  // Closing with unsaved changes asks first (a model takes minutes to define; one stray click should not lose it).
  const isDirty = useMemo(
    () => JSON.stringify(formData) !== JSON.stringify(model ? { ...model } : { ...initModel }),
    [formData, model]
  )
  const requestClose = () => (isDirty ? setDiscardOpen(true) : close())

  const errors = useMemo(
    () => validateModel(formData, existingModels, model?.name),
    [formData, existingModels, model?.name]
  )

  const hasUnnamedAttributes = useMemo(
    () => formData.fields.some((f) => !f.key || f.key.trim() === ""),
    [formData.fields]
  )

  const isFormValid = errors.summary.length === 0

  // A model whose reference chain leads back to this one would create a cycle.
  const referenceOptions = useMemo(
    () =>
      existingModels.filter(
        (m) => m.name !== model?.name && !(model?.name && referenceReaches(m.name, model.name, existingModels))
      ),
    [existingModels, model?.name]
  )

  const availableAttributes = useMemo(
    () => [...new Set(formData.fields.map((f) => f.key).filter(Boolean))] as string[],
    [formData.fields]
  )

  const dependentModels = useMemo(() => {
    if (!model?.name) return []
    return existingModels.filter((m) => m.reference_model === model.name)
  }, [existingModels, model?.name])

  const relatedRecordsTotal = useMemo(
    () => Object.values(relatedCounts).reduce((sum, n) => sum + n, 0),
    [relatedCounts]
  )

  const idPreview = useMemo(() => {
    const localPart = formData.id_format.join("_")
    if (formData.reference_model && formData.inherit_reference_id) {
      const refModel = existingModels.find((m) => m.name === formData.reference_model)
      const refPrefix = refModel?.id_format?.length ? `${refModel.id_format.join("_")}_` : ""
      return `${refPrefix}${localPart}`
    }
    return localPart
  }, [formData.id_format, formData.reference_model, formData.inherit_reference_id, existingModels])

  const handleAddAttribute = () => {
    if (isControlledMode) return
    setFormData((prev) => ({
      ...prev,
      fields: [...prev.fields, { ...initAttribute }],
    }))
  }

  const handleDeleteAttribute = (index: number) => {
    if (isControlledMode) return
    setFormData((prev) => {
      const fields = prev.fields.filter((_, i) => i !== index)
      return { ...prev, fields, id_format: prev.id_format.filter((key) => fields.some((f) => f.key === key)) }
    })
  }

  // While a name is typed it can be the name of another attribute for a moment, and must not take over its tick. So
  // each key renames from the name and the ticks before the typing, until something else changes the ticks.
  const typing = useRef({ index: -1, key: "", from: [] as string[], to: [] as string[] })

  const handleAttributeChange = (index: number, field: Partial<ResearchFilter>) => {
    // In controlled mode only description may change
    if (isControlledMode) {
      const allowedKeys = Object.keys(field)
      if (allowedKeys.length !== 1 || allowedKeys[0] !== "description") return
    }
    // Renaming a ticked identifier attribute must keep id_format pointing at it.
    let renamed: string[] | undefined
    if (field.key !== undefined) {
      const last = typing.current
      const goesOn = last.index === index && last.to === formData.id_format
      const { key, from } = goesOn ? last : { key: formData.fields[index].key, from: formData.id_format }
      renamed = renameIdFormatKey(from, key, field.key)
      typing.current = { index, key, from, to: renamed }
    }
    setFormData((prev) => {
      const updatedFields = [...prev.fields]
      updatedFields[index] = { ...updatedFields[index], ...field }
      return { ...prev, fields: updatedFields, id_format: renamed ?? prev.id_format }
    })
  }

  const handleTsvImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (isControlledMode) return
    const file = event.target.files?.[0]
    if (!file) return

    try {
      const newAttributes = (await readTsvHeader(file)).map((key) => ({ ...initAttribute, key, tsvKey: key }))
      setFormData((prev) => ({ ...prev, fields: [...prev.fields, ...newAttributes] }))
    } catch (error) {
      notify.error(error)
    }
  }

  /** Fills a select attribute's options with the distinct values of the TSV column named like the attribute. */
  const handleOptionsFromTsv = async (index: number, file: File | undefined) => {
    const attr = formData.fields[index]
    if (!file || !attr) return
    try {
      const column = (attr.tsvKey || attr.key).trim()
      // shortcut: only the first 8 MB are scanned, which is plenty for the distinct values of a categorical column
      const found = distinctColumnValues(await file.slice(0, 8 * 1024 * 1024).text(), column, Boolean(attr.multi))
      if (found.missing) notify.error(new Error(`The file has no column named "${column}": rename the attribute like the column first`))
      else if (found.tooMany) notify.error(new Error(`"${column}" has more than 200 distinct values: it looks like free text, not a list of options`))
      else if (found.values.length === 0) notify.error(new Error(`"${column}" has no values to use as options`))
      else {
        handleAttributeChange(index, { choices: found.values })
        notify.success(
          `${found.values.length} option${found.values.length !== 1 ? "s" : ""} read from "${column}"` +
            (found.withComma ? ` (${found.withComma} cells with a comma were skipped: tick "Allow multiple selections" if they hold several values)` : "")
        )
      }
    } catch (error) {
      notify.error(error)
    }
  }

  const toggleIdFormat = (key: string) => {
    if (isControlledMode) return
    setFormData((prev) => {
      if (prev.id_format.includes(key)) {
        return { ...prev, id_format: prev.id_format.filter((k) => k !== key) }
      }
      return { ...prev, id_format: [...prev.id_format, key] }
    })
  }

  const handleSubmit = async () => {
    if (!isFormValid || !onSaveCallback) return

    const cleanedModel = cleanModelForSave(formData)

    const override = formMode === "standalone-edit-override"
    setSubmitting(true)
    try {
      await onSaveCallback(cleanedModel, override)
      close()
    } catch {
      // Caller is expected to notify; keep sheet open on failure
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && !submitting && requestClose()}>
      <SheetContent side="right" className="w-full sm:max-w-[800px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{model ? `Edit: ${model.name}` : "Create New Model"}</SheetTitle>
          <SheetDescription>Define your data model structure and attributes</SheetDescription>
        </SheetHeader>

        {isPhone ? (
          <EmptyState
            variant="no-results"
            icon={Monitor}
            title="Model editor needs a larger screen"
            description="Creating and editing model schemas isn't supported on phones. Open Scientry on a tablet or desktop."
            primaryAction={{ label: "Close", onClick: close }}
            className="mt-8 border-0 bg-transparent"
          />
        ) : (
        <div className="space-y-6 mt-6 px-4">
          {showModeToggle && (
            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div className="flex items-center gap-2 text-sm">
                <Shield className="size-4 text-muted-foreground" />
                <span>
                  {isControlledMode
                    ? "Controlled mode — structure locked; descriptions editable"
                    : "Override mode — structural edits enabled"}
                </span>
              </div>
              <Button variant="outline" size="sm" onClick={toggleOverride} type="button">
                {isControlledMode ? "Enable override mode" : "Return to controlled mode"}
              </Button>
            </div>
          )}

          {showOverrideBanner && (
            <Alert variant="destructive" className="border-amber-500/50 bg-amber-500/10 text-foreground">
              <AlertTriangle className="size-4 text-amber-600" />
              <AlertTitle className="text-amber-800 dark:text-amber-200">Override Mode Active</AlertTitle>
              <AlertDescription className="space-y-2 text-muted-foreground">
                <p>Changes to model structure may affect existing data.</p>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  <li>
                    Existing records: <span className="font-medium text-foreground">{recordCount}</span>
                  </li>
                  <li>
                    Dependent models:{" "}
                    <span className="font-medium text-foreground">{dependentModels.length}</span>
                    {dependentModels.length > 0 && (
                      <span className="text-muted-foreground">
                        {" "}
                        ({dependentModels.map((m) => m.name).join(", ")})
                      </span>
                    )}
                  </li>
                  <li>
                    Related records in dependents:{" "}
                    <span className="font-medium text-foreground">
                      {relatedLoading ? "…" : relatedRecordsTotal}
                    </span>
                  </li>
                </ul>
                <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
                  Proceed with caution: ensure all changes are intentional and necessary.
                </p>
              </AlertDescription>
            </Alert>
          )}

          {/* Model Information */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Model Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="model-name">
                  Model Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="model-name"
                  value={formData.name}
                  onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g., Sample, Experiment, Observation"
                  aria-invalid={Boolean(errors.name)}
                  className={errors.name ? "border-destructive" : ""}
                />
                {formData.name.length > 0 && errors.name && (
                  <small className="text-destructive">{errors.name}</small>
                )}
                {model && formData.name.trim() !== model.name && (
                  <small className="text-amber-700 dark:text-amber-300">
                    Renaming will update existing records and dependent models&apos; references.
                  </small>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="model-description">Description</Label>
                <Textarea
                  id="model-description"
                  value={formData.description}
                  onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe what this model represents..."
                  rows={2}
                />
              </div>

              {existingModels.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="reference-model">Reference Model (optional)</Label>
                  <Select
                    value={formData.reference_model || "__none__"}
                    onValueChange={(value) =>
                      setFormData((prev) => ({
                        ...prev,
                        reference_model: value === "__none__" ? undefined : value,
                        inherit_reference_id:
                          value === "__none__" ? false : prev.inherit_reference_id,
                      }))
                    }
                    disabled={isControlledMode}
                  >
                    <SelectTrigger id="reference-model">
                      <SelectValue placeholder="Select a reference model" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">None</SelectItem>
                      {referenceOptions.map((m) => (
                        <SelectItem key={m.name} value={m.name}>
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.reference && <small className="text-destructive">{errors.reference}</small>}
                </div>
              )}

              {formData.reference_model && (
                <div className="flex items-start gap-2 p-4 bg-muted rounded-lg">
                  <Checkbox
                    id="inherit-id"
                    checked={formData.inherit_reference_id || false}
                    disabled={isControlledMode}
                    onCheckedChange={(checked) =>
                      setFormData((prev) => ({ ...prev, inherit_reference_id: checked as boolean }))
                    }
                  />
                  <Label
                    htmlFor="inherit-id"
                    className={isControlledMode ? "text-muted-foreground" : "cursor-pointer"}
                  >
                    Inherit reference ID
                  </Label>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Attributes */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Configure Attributes</CardTitle>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleAddAttribute}
                    disabled={isControlledMode}
                    type="button"
                  >
                    <Plus className="mr-2 size-4" />
                    Add
                  </Button>
                  <div className="relative">
                    <Button variant="outline" size="sm" asChild disabled={isControlledMode}>
                      <label className={isControlledMode ? "pointer-events-none opacity-50" : ""}>
                        <input
                          type="file"
                          accept=".tsv"
                          className="hidden"
                          onChange={handleTsvImport}
                          disabled={isControlledMode}
                        />
                        TSV
                      </label>
                    </Button>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {formData.fields.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center border-2 border-dashed rounded-lg">
                  <Info className="size-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">
                    No attributes yet. Add your first attribute manually or import from TSV.
                  </p>
                </div>
              ) : (
                formData.fields.map((attr, index) => (
                  <Card key={index} className={Object.entries(errors.fields[index] ?? {}).some(([k, v]) => k !== "keyWarning" && v) ? "border-destructive" : ""}>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-sm">ATTRIBUTE {index + 1}</CardTitle>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteAttribute(index)}
                          aria-label={`Delete attribute ${index + 1}`}
                          disabled={isControlledMode}
                          type="button"
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor={`attr-key-${index}`}>Attribute Name</Label>
                        <Input
                          id={`attr-key-${index}`}
                          value={attr.key}
                          onChange={(e) => handleAttributeChange(index, { key: e.target.value })}
                          placeholder="Enter attribute name"
                          disabled={isControlledMode}
                          aria-invalid={Boolean(errors.fields[index]?.key)}
                          className={errors.fields[index]?.key ? "border-destructive" : ""}
                        />
                        {errors.fields[index]?.key && (
                          <small className="text-destructive">{errors.fields[index].key}</small>
                        )}
                        {attr.storedKey && attr.key.trim() !== attr.storedKey && !errors.fields[index]?.key && (
                          <small className="text-amber-700 dark:text-amber-300">
                            Saving moves the values stored under &quot;{attr.storedKey}&quot; to the new name.
                          </small>
                        )}
                        {errors.fields[index]?.keyWarning && (
                          <small className="text-amber-700 dark:text-amber-300">{errors.fields[index].keyWarning}</small>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Type</Label>
                          <Select
                            value={attr.type}
                            disabled={isControlledMode}
                            onValueChange={(value: "text" | "date" | "number" | "select") =>
                              handleAttributeChange(index, {
                                type: value,
                                choices: value === "select" ? [] : undefined,
                              })
                            }
                          >
                            <SelectTrigger aria-label={`Type of ${attr.key || "the attribute"}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="text">Text</SelectItem>
                              <SelectItem value="date">Date</SelectItem>
                              <SelectItem value="number">Number</SelectItem>
                              <SelectItem value="select">Select</SelectItem>
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-muted-foreground">{TYPE_HELP[attr.type]}</p>
                        </div>

                        <div className="space-y-2 flex items-end">
                          <div className="flex items-center gap-2 h-10">
                            <Checkbox
                              id={`required-${index}`}
                              checked={attr.required}
                              disabled={isControlledMode}
                              onCheckedChange={(checked) =>
                                handleAttributeChange(index, { required: checked as boolean })
                              }
                            />
                            <Label
                              htmlFor={`required-${index}`}
                              className={isControlledMode ? "text-muted-foreground" : "cursor-pointer"}
                            >
                              Required
                            </Label>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Description</Label>
                        <Textarea
                          value={attr.description || ""}
                          onChange={(e) => handleAttributeChange(index, { description: e.target.value })}
                          placeholder="Describe this attribute (optional)"
                          rows={2}
                        />
                      </div>

                      {attr.type === "select" && (
                        <div className="space-y-2 p-4 bg-muted rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <Checkbox
                              id={`multi-${index}`}
                              checked={attr.multi || false}
                              disabled={isControlledMode}
                              onCheckedChange={(checked) =>
                                handleAttributeChange(index, { multi: checked as boolean })
                              }
                            />
                            <Label
                              htmlFor={`multi-${index}`}
                              className={isControlledMode ? "text-muted-foreground" : "cursor-pointer"}
                            >
                              Allow multiple selections
                            </Label>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <Label>Options (one per line)</Label>
                            {!isControlledMode && (
                              <Button type="button" variant="outline" size="sm" asChild>
                                <label className="cursor-pointer">
                                  Fill from a TSV column
                                  <input
                                    type="file"
                                    accept=".tsv,.txt"
                                    className="hidden"
                                    onChange={(e) => {
                                      void handleOptionsFromTsv(index, e.target.files?.[0])
                                      e.target.value = ""
                                    }}
                                  />
                                </label>
                              </Button>
                            )}
                          </div>
                          <Textarea
                            value={attr.choices?.join("\n") || ""}
                            disabled={isControlledMode}
                            // Keep raw lines while typing (blank lines included); normalise on blur/submit.
                            onChange={(e) => handleAttributeChange(index, { choices: e.target.value.split("\n") })}
                            onBlur={() => handleAttributeChange(index, { choices: normalizeChoices(attr.choices) })}
                            placeholder={"Option 1\nOption 2\nOption 3"}
                            rows={5}
                            className={errors.fields[index]?.choices ? "border-destructive" : ""}
                          />
                          {errors.fields[index]?.choices && (
                            <small className="text-destructive">{errors.fields[index].choices}</small>
                          )}
                        </div>
                      )}

                      {attr.type !== "select" && (
                        <div className="space-y-2">
                          <Label>Validation Regex (optional)</Label>
                          <Input
                            value={attr.regex || ""}
                            disabled={isControlledMode}
                            onChange={(e) => handleAttributeChange(index, { regex: e.target.value })}
                            placeholder="e.g., ^[A-Z0-9]+$"
                            aria-invalid={Boolean(errors.fields[index]?.regex)}
                            className={errors.fields[index]?.regex ? "border-destructive" : ""}
                          />
                          {errors.fields[index]?.regex && (
                            <small className="text-destructive">{errors.fields[index].regex}</small>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </CardContent>
          </Card>

          {/* Identifier Mapping */}
          {availableAttributes.length > 0 && !hasUnnamedAttributes && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Identifier Mapping</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">
                  Select which attributes will form the unique identifier for this model
                </p>
                <div className="grid grid-cols-2 gap-4">
                  {availableAttributes.map((key) => (
                    <div key={key} className="flex items-center gap-2">
                      <Checkbox
                        id={`id-attr-${key}`}
                        checked={formData.id_format.includes(key)}
                        disabled={isControlledMode}
                        onCheckedChange={() => toggleIdFormat(key)}
                      />
                      <Label
                        htmlFor={`id-attr-${key}`}
                        className={isControlledMode ? "text-muted-foreground" : "cursor-pointer"}
                      >
                        {key}
                      </Label>
                    </div>
                  ))}
                </div>
                {formData.id_format.length > 0 && (
                  <div className="mt-4 p-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg border-2 border-emerald-200 dark:border-emerald-800">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Info className="size-4 text-emerald-600 shrink-0" />
                        <span className="font-semibold text-sm">SELECTED IDENTIFIER:</span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-400 text-sm break-all">
                          {idPreview}
                        </span>
                      </div>
                      {formData.reference_model && formData.inherit_reference_id && (
                        <p className="text-xs text-muted-foreground pl-6">
                          Includes inherited prefix from{" "}
                          <span className="font-medium">{formData.reference_model}</span>
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Validation Errors */}
          {!isFormValid && (
            <div className="p-4 bg-destructive/10 border border-destructive rounded-lg" role="alert">
              <p className="text-sm text-destructive font-semibold mb-2">Please fix the following issues:</p>
              <ul className="text-sm text-destructive list-disc list-inside space-y-1">
                {errors.summary.map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        )}

        {!isPhone && (
        <SheetFooter className="mt-auto border-t pt-4">
          <Button variant="outline" onClick={requestClose} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={() => void handleSubmit()} disabled={!isFormValid || !onSaveCallback || submitting}>
            {submitting ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Saving...
              </>
            ) : model ? (
              "Update Model"
            ) : (
              "Create Model"
            )}
          </Button>
        </SheetFooter>
        )}
      </SheetContent>
      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your changes?</AlertDialogTitle>
            <AlertDialogDescription>The changes to this model have not been saved and will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setDiscardOpen(false)
                close()
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  )
}
