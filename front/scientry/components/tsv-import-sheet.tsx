"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Loader2,
  Upload,
  Monitor,
  Wand2,
} from "lucide-react"
import { readTsvHeader, autoMatchColumns, analyzeHeader, parseImportResult, tsvValues } from "@/lib/tsv-utils"
import { uploadRecordsTsv } from "@/lib/api"
import { toMultiValues } from "@/lib/multi-value"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import type { ResearchModel } from "@/types"
import { useIsMobile } from "@/hooks/use-mobile"
import { EmptyState } from "@/components/empty-state"

interface TsvImportSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  modelName: string
  currentModel: ResearchModel
  refModel: ResearchModel | null
  /** Re-fetch the records table after a successful import. */
  onSuccess: () => void
}

type StepId = "file" | "mapping" | "reference" | "behaviour" | "preflight"

const NONE_VALUE = "__none__"
/** Bounded, cheap preview read — avoids loading the whole (possibly 10k-row) file just to sample it. */
const SAMPLE_BYTES = 65536
const SAMPLE_ROWS = 25

async function sampleDataRows(file: File): Promise<string[][]> {
  const text = await file.slice(0, SAMPLE_BYTES).text()
  const lines = text.split("\n").filter((line) => line.length > 0)
  return lines.slice(1, 1 + SAMPLE_ROWS).map(tsvValues)
}

/**
 * Multi-step TSV import wizard — port of `TSVImport.vue` / `TSVImportModal.vue`. Steps: file →
 * column mapping → reference columns (only when the model has a `reference_model`) → conflict
 * behaviour → pre-flight review → upload with progress → result summary.
 */
export function TsvImportSheet({
  open,
  onOpenChange,
  projectId,
  modelName,
  currentModel,
  refModel,
  onSuccess,
}: TsvImportSheetProps) {
  const isPhone = useIsMobile()
  const hasReference = Boolean(refModel)
  const steps = useMemo<StepId[]>(
    () =>
      hasReference
        ? ["file", "mapping", "reference", "behaviour", "preflight"]
        : ["file", "mapping", "behaviour", "preflight"],
    [hasReference]
  )

  const [stepIndex, setStepIndex] = useState(0)
  const [file, setFile] = useState<File | null>(null)
  // Raw header cells (positions matter for row sampling); `tsvColumns` is the safe, selectable subset.
  const [tsvHeaders, setTsvHeaders] = useState<string[]>([])
  const headerInfo = useMemo(() => analyzeHeader(tsvHeaders), [tsvHeaders])
  const tsvColumns = headerInfo.columns
  const [importError, setImportError] = useState<string | null>(null)
  const [mapping, setMapping] = useState<Record<string, string | null>>({})
  const [referenceFields, setReferenceFields] = useState<string[]>([])
  const [behaviour, setBehaviour] = useState<"SKIP" | "UPDATE">("SKIP")
  const [parsing, setParsing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<string | null>(null)
  const [sampleWarnings, setSampleWarnings] = useState<string[]>([])
  const [checkingSample, setCheckingSample] = useState(false)

  useEffect(() => {
    if (open) return
    setStepIndex(0)
    setFile(null)
    setTsvHeaders([])
    setImportError(null)
    setMapping({})
    setReferenceFields([])
    setBehaviour("SKIP")
    setUploading(false)
    setProgress(0)
    setResult(null)
    setSampleWarnings([])
  }, [open])

  const handleClose = () => {
    if (uploading) return
    onOpenChange(false)
  }

  const handleFileChange = async (selected: File | null) => {
    if (!selected) return
    setFile(selected)
    setImportError(null)
    setParsing(true)
    try {
      const headers = await readTsvHeader(selected)
      setTsvHeaders(headers)
      setMapping(autoMatchColumns(currentModel.fields.map((f) => f.key), analyzeHeader(headers).columns))
      setReferenceFields([])
    } catch (error) {
      notify.error(error instanceof Error ? error : new Error("Unable to read the TSV header"))
      setFile(null)
      setTsvHeaders([])
    } finally {
      setParsing(false)
    }
  }

  const reAutoMatch = () => {
    setMapping(autoMatchColumns(currentModel.fields.map((f) => f.key), tsvColumns))
  }

  const missingRequired = useMemo(
    () => currentModel.fields.filter((f) => f.required && !mapping[f.key]),
    [currentModel, mapping]
  )

  const toggleReferenceColumn = (column: string, checked: boolean) => {
    setReferenceFields((prev) => (checked ? [...prev, column] : prev.filter((c) => c !== column)))
  }

  // Best-effort pre-flight warnings from a small row sample — never blocks the import.
  useEffect(() => {
    if (steps[stepIndex] !== "preflight" || !file) return
    let cancelled = false
    setCheckingSample(true)
    sampleDataRows(file)
      .then((rows) => {
        if (cancelled) return
        const warnings: string[] = []
        currentModel.fields.forEach((field) => {
          const column = mapping[field.key]
          if (!column) return
          const colIndex = tsvHeaders.indexOf(column)
          if (colIndex === -1) return
          const values = rows
            .map((row) => row[colIndex])
            .filter((v): v is string => v !== undefined && v !== "")
          if (values.length === 0) return

          if (field.type === "select" && field.choices && field.choices.length > 0) {
            const single = field.multi ? values.flatMap(toMultiValues) : values
            const invalid = Array.from(new Set(single.filter((v) => !field.choices!.includes(v))))
            if (invalid.length > 0) {
              warnings.push(
                `"${field.key}": sample values not in allowed choices (${invalid.slice(0, 3).join(", ")})`
              )
            }
          } else if (field.regex) {
            try {
              const pattern = new RegExp(field.regex)
              const invalid = Array.from(new Set(values.filter((v) => !pattern.test(v))))
              if (invalid.length > 0) {
                warnings.push(
                  `"${field.key}": sample values don't match pattern ${field.regex} (${invalid.slice(0, 3).join(", ")})`
                )
              }
            } catch {
              // Invalid regex on the model definition itself — nothing useful to warn about here.
            }
          }
        })
        setSampleWarnings(warnings)
      })
      .catch(() => {
        if (!cancelled) setSampleWarnings([])
      })
      .finally(() => {
        if (!cancelled) setCheckingSample(false)
      })
    return () => {
      cancelled = true
    }
  }, [stepIndex, steps, file, mapping, tsvHeaders, currentModel])

  const canProceed = (id: StepId): boolean => {
    if (id === "file") return Boolean(file && tsvColumns.length > 0 && headerInfo.duplicates.length === 0)
    if (id === "reference") return referenceFields.length > 0
    return true
  }

  const goNext = () => setStepIndex((i) => Math.min(i + 1, steps.length - 1))
  const goBack = () => setStepIndex((i) => Math.max(i - 1, 0))

  const handleSubmit = async () => {
    if (!file || missingRequired.length > 0) return
    if (hasReference && referenceFields.length === 0) return

    const map: Record<string, string> = {}
    currentModel.fields.forEach((field) => {
      const column = mapping[field.key]
      if (column) map[field.key] = column
    })

    setUploading(true)
    setProgress(0)
    setImportError(null)
    try {
      const message = await uploadRecordsTsv(
        projectId,
        modelName,
        { file, map, referenceFields, behaviour },
        setProgress
      )
      setResult(message)
      notify.success(message)
      onSuccess()
    } catch (error) {
      // Rows before the failing one may already be committed: show a persistent panel, not a toast,
      // and refresh the table.
      setImportError(error instanceof Error ? error.message : "Import failed")
      onSuccess()
    } finally {
      setUploading(false)
    }
  }

  const currentStepId = steps[stepIndex]
  const resultSummary = result ? parseImportResult(result) : null

  return (
    <Sheet open={open} onOpenChange={(next) => (!next ? handleClose() : onOpenChange(next))}>
      <SheetContent className="w-full sm:max-w-[640px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Import records from TSV</SheetTitle>
          <SheetDescription>
            Upload a tab-separated file and map its columns to {modelName} fields.
          </SheetDescription>
        </SheetHeader>

        {isPhone ? (
          <EmptyState
            variant="no-results"
            icon={Monitor}
            title="TSV import needs a larger screen"
            description="Column mapping and bulk upload aren't practical on phones. Open this page on a tablet or desktop."
            primaryAction={{ label: "Close", onClick: handleClose }}
            className="mt-8 border-0 bg-transparent"
          />
        ) : (
        <>
        <div className="mt-2 flex flex-col gap-6 px-4">
          {!result && !uploading && (
            <div className="flex items-center">
              {steps.map((id, index) => (
                <div key={id} className="flex items-center flex-1 last:flex-none">
                  <div
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium",
                      index === stepIndex
                        ? "bg-primary text-primary-foreground"
                        : index < stepIndex
                          ? "bg-primary/20 text-primary"
                          : "bg-muted text-muted-foreground"
                    )}
                  >
                    {index + 1}
                  </div>
                  {index < steps.length - 1 && (
                    <div
                      className={cn("h-px flex-1 mx-2", index < stepIndex ? "bg-primary/40" : "bg-border")}
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {importError && !uploading && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium">Import failed</p>
                <p>{importError}</p>
                <p className="text-xs">
                  Rows before the failing one may already have been imported (the records list was refreshed).
                  Fix the file, go back and choose it again; with &quot;Skip&quot; existing rows are left untouched.
                </p>
              </div>
            </div>
          )}

          {result ? (
            <div className="flex flex-col items-center gap-4 py-6 text-center">
              <CheckCircle2 className="size-10 text-emerald-500" />
              <h3 className="text-lg font-semibold">Import complete</h3>
              {resultSummary ? (
                <div className="grid grid-cols-3 gap-3 w-full">
                  <div className="rounded-lg border p-3">
                    <p className="text-2xl font-semibold text-emerald-600">{resultSummary.created}</p>
                    <p className="text-xs text-muted-foreground">Created</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-2xl font-semibold text-amber-600">{resultSummary.skipped}</p>
                    <p className="text-xs text-muted-foreground">Skipped</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-2xl font-semibold text-blue-600">{resultSummary.updated}</p>
                    <p className="text-xs text-muted-foreground">Updated</p>
                  </div>
                  {resultSummary.repeated > 0 && (
                    <p className="col-span-3 text-sm text-muted-foreground">
                      {resultSummary.repeated} row{resultSummary.repeated !== 1 ? "s" : ""} ignored: the same record id
                      already came earlier in the file.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{result}</p>
              )}
            </div>
          ) : uploading ? (
            <div className="flex flex-col items-center gap-4 py-10 text-center">
              <Loader2 className="size-8 animate-spin text-muted-foreground" />
              <div className="w-full space-y-2">
                <Progress value={progress} />
                <p className="text-sm text-muted-foreground">Uploading… {progress}%</p>
              </div>
            </div>
          ) : (
            <>
              {currentStepId === "file" && (
                <div className="space-y-3">
                  <Label>TSV file</Label>
                  <label
                    htmlFor="tsv-file-input"
                    className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-8 text-center cursor-pointer hover:bg-muted/50 focus-within:ring-2 focus-within:ring-ring transition-colors"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault()
                      void handleFileChange(e.dataTransfer.files?.[0] ?? null)
                    }}
                  >
                    <FileUp className="size-8 text-muted-foreground" />
                    <span className="text-sm font-medium">
                      {file ? file.name : "Drop a .tsv file here or click to browse"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {parsing ? "Reading header…" : "Tab-separated values, first row is the header"}
                    </span>
                    <input
                      id="tsv-file-input"
                      type="file"
                      accept=".tsv,text/tab-separated-values"
                      className="sr-only"
                      onChange={(e) => {
                        void handleFileChange(e.target.files?.[0] ?? null)
                        e.target.value = "" // or choosing the corrected file again changes nothing
                      }}
                    />
                  </label>
                  {tsvColumns.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Found {tsvColumns.length} column{tsvColumns.length !== 1 ? "s" : ""}:{" "}
                      {tsvColumns.join(", ")}
                    </p>
                  )}
                  {file && !parsing && tsvColumns.length === 0 && (
                    <p role="alert" className="text-sm text-destructive">
                      No usable header found: the first row must name the columns.
                    </p>
                  )}
                  {headerInfo.duplicates.length > 0 && (
                    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                      <AlertCircle className="size-4 shrink-0 mt-0.5" />
                      <span>
                        Duplicate column header{headerInfo.duplicates.length !== 1 ? "s" : ""}:{" "}
                        {headerInfo.duplicates.join(", ")}. Rename them in the file and select it again.
                      </span>
                    </div>
                  )}
                  {headerInfo.blankPositions.length > 0 && (
                    <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm text-amber-800 dark:text-amber-300">
                      <AlertCircle className="size-4 shrink-0 mt-0.5" />
                      <span>
                        Empty header cell at column position{headerInfo.blankPositions.length !== 1 ? "s" : ""}{" "}
                        {headerInfo.blankPositions.join(", ")}: {headerInfo.blankPositions.length !== 1 ? "those columns are" : "that column is"} ignored.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {currentStepId === "mapping" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label>Map model fields to TSV columns</Label>
                    <Button type="button" variant="outline" size="sm" onClick={reAutoMatch}>
                      <Wand2 className="size-4 mr-2" />
                      Auto-match
                    </Button>
                  </div>
                  <div className="space-y-3">
                    {currentModel.fields.map((field) => {
                      const value = mapping[field.key]
                      const unmapped = field.required && !value
                      return (
                        <div key={field.key} className="grid grid-cols-2 gap-3 items-start">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium">{field.key}</span>
                              {field.required && (
                                <Badge variant={unmapped ? "destructive" : "outline"} className="text-xs">
                                  required
                                </Badge>
                              )}
                            </div>
                            {field.description && (
                              <p className="text-xs text-muted-foreground">{field.description}</p>
                            )}
                          </div>
                          <div>
                            <Select
                              value={value ?? NONE_VALUE}
                              onValueChange={(next) =>
                                setMapping((prev) => ({
                                  ...prev,
                                  [field.key]: next === NONE_VALUE ? null : next,
                                }))
                              }
                            >
                              <SelectTrigger className={cn("w-full", unmapped && "border-destructive")} aria-label={`TSV column for ${field.key}`}>
                                <SelectValue placeholder="Select TSV column" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={NONE_VALUE}>— Not mapped —</SelectItem>
                                {tsvColumns.map((column) => (
                                  <SelectItem key={column} value={column}>
                                    {column}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {unmapped && (
                              <p className="text-xs text-destructive mt-1">This field is required</p>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {currentStepId === "reference" && refModel && (
                <div className="space-y-3">
                  <Label>Reference model columns</Label>
                  <p className="text-sm text-muted-foreground">
                    Select the TSV columns that combine to identify the {refModel.name} record —
                    matching id format{" "}
                    <span className="font-mono">{refModel.id_format.join("_")}</span>. The order you
                    check them in matters.
                  </p>
                  <div className="max-h-72 overflow-y-auto rounded-md border p-3 space-y-2">
                    {tsvColumns.map((column) => {
                      const order = referenceFields.indexOf(column)
                      const checked = order !== -1
                      return (
                        <div key={column} className="flex items-center gap-2">
                          <Checkbox
                            id={`ref-col-${column}`}
                            checked={checked}
                            onCheckedChange={(next) => toggleReferenceColumn(column, Boolean(next))}
                          />
                          <label htmlFor={`ref-col-${column}`} className="flex-1 cursor-pointer text-sm">
                            {column}
                          </label>
                          {checked && <Badge variant="secondary">{order + 1}</Badge>}
                        </div>
                      )
                    })}
                  </div>
                  {referenceFields.length === 0 && (
                    <p className="text-xs text-destructive">Select at least one column</p>
                  )}
                </div>
              )}

              {currentStepId === "behaviour" && (
                <div className="space-y-3">
                  <Label>Conflict behaviour</Label>
                  <p className="text-sm text-muted-foreground">
                    How should rows that match an already-existing record be handled?
                  </p>
                  <RadioGroup
                    value={behaviour}
                    onValueChange={(v) => setBehaviour(v as "SKIP" | "UPDATE")}
                  >
                    <label className="flex items-start gap-3 rounded-lg border p-3 cursor-pointer">
                      <RadioGroupItem value="SKIP" className="mt-1" />
                      <span>
                        <span className="block font-medium">Skip</span>
                        <span className="block text-sm text-muted-foreground">
                          Leave existing records untouched and ignore the conflicting row.
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-3 rounded-lg border p-3 cursor-pointer">
                      <RadioGroupItem value="UPDATE" className="mt-1" />
                      <span>
                        <span className="block font-medium">Update</span>
                        <span className="block text-sm text-muted-foreground">
                          Overwrite the existing record&apos;s fields with the new row&apos;s values.
                        </span>
                      </span>
                    </label>
                  </RadioGroup>
                </div>
              )}

              {currentStepId === "preflight" && (
                <div className="space-y-4">
                  <Label>Review before import</Label>
                  <div className="rounded-lg border p-3 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">File</span>
                      <span className="font-medium">{file?.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Mapped fields</span>
                      <span className="font-medium">
                        {Object.values(mapping).filter(Boolean).length} / {currentModel.fields.length}
                      </span>
                    </div>
                    {hasReference && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Reference columns</span>
                        <span className="font-medium">{referenceFields.join(" + ") || "—"}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">On conflict</span>
                      <span className="font-medium">{behaviour}</span>
                    </div>
                  </div>

                  {missingRequired.length > 0 && (
                    <div className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                      <AlertCircle className="size-4 shrink-0 mt-0.5" />
                      <span>
                        Required field{missingRequired.length !== 1 ? "s" : ""}{" "}
                        {missingRequired.map((f) => f.key).join(", ")}{" "}
                        {missingRequired.length !== 1 ? "are" : "is"} not mapped. Go back to Mapping to
                        fix this before importing.
                      </span>
                    </div>
                  )}

                  {checkingSample ? (
                    <p className="text-xs text-muted-foreground flex items-center gap-2">
                      <Loader2 className="size-3 animate-spin" /> Sampling rows for potential issues…
                    </p>
                  ) : sampleWarnings.length > 0 ? (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm text-amber-800 dark:text-amber-300">
                      <AlertCircle className="size-4 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-medium">Possible data issues (based on a sample of rows):</p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {sampleWarnings.map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </>
          )}
        </div>

        <SheetFooter className="mt-auto border-t pt-4">
          {result ? (
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          ) : uploading ? null : (
            <>
              <Button type="button" variant="outline" onClick={stepIndex === 0 ? handleClose : goBack}>
                {stepIndex === 0 ? "Cancel" : "Back"}
              </Button>
              {currentStepId === "preflight" ? (
                <Button onClick={() => void handleSubmit()} disabled={missingRequired.length > 0}>
                  <Upload className="size-4 mr-2" />
                  Upload
                </Button>
              ) : (
                <Button onClick={goNext} disabled={!canProceed(currentStepId)}>
                  Next
                </Button>
              )}
            </>
          )}
        </SheetFooter>
        </>
        )}
      </SheetContent>
    </Sheet>
  )
}
