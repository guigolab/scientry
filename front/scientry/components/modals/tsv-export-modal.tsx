"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Download, Link as LinkIcon, Loader2 } from "lucide-react"
import { downloadRecordsTsv } from "@/lib/api"
import { notify } from "@/lib/notify"
import type { ResearchModel } from "@/types"

interface TsvExportModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  modelName: string
  currentModel: ResearchModel
  /** Full project schema models, used to walk the reference chain up from currentModel. */
  allModels: ResearchModel[]
  /** Query params (field__operator=value convention) for the records page's active filters. */
  activeFilters?: Record<string, unknown>
}

/** The models above `model`, nearest first. */
function modelsAbove(model: ResearchModel, models: ResearchModel[]): ResearchModel[] {
  const chain: ResearchModel[] = []
  let parent = models.find((m) => m.name === model.reference_model)
  while (parent && parent.name !== model.name && !chain.includes(parent)) {
    chain.push(parent)
    const next = parent.reference_model
    parent = models.find((m) => m.name === next)
  }
  return chain
}

/**
 * TSV export field-selection modal — port of `TSVExportModal.vue`. One tab per model in the
 * reference chain, "Current Only" / "All Fields" shortcuts, and an "apply current filters"
 * toggle that forwards the records page's active filters to the export request.
 */
export function TsvExportModal({
  open,
  onOpenChange,
  projectId,
  modelName,
  currentModel,
  allModels,
  activeFilters,
}: TsvExportModalProps) {
  const hasReference = Boolean(currentModel.reference_model)
  const referenceModels = useMemo(
    () => modelsAbove(currentModel, allModels),
    [currentModel, allModels]
  )

  const [selectedByModel, setSelectedByModel] = useState<Record<string, string[]>>({})
  const [applyFilters, setApplyFilters] = useState(true)
  const [activeTab, setActiveTab] = useState(currentModel.name)
  const [exporting, setExporting] = useState(false)

  const currentModelFieldKeys = useMemo(() => {
    const keys = currentModel.fields.map((f) => f.key)
    return hasReference ? [...keys, "reference_id"] : keys
  }, [currentModel, hasReference])

  const selectCurrentOnly = () => {
    const next: Record<string, string[]> = { [currentModel.name]: [...currentModelFieldKeys] }
    referenceModels.forEach((m) => {
      next[m.name] = []
    })
    setSelectedByModel(next)
  }

  const selectAll = () => {
    const next: Record<string, string[]> = { [currentModel.name]: [...currentModelFieldKeys] }
    referenceModels.forEach((m) => {
      next[m.name] = m.fields.map((f) => f.key)
    })
    setSelectedByModel(next)
  }

  useEffect(() => {
    if (!open) return
    setActiveTab(currentModel.name)
    setApplyFilters(true)
    selectCurrentOnly()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, currentModel.name])

  const toggleField = (targetModel: string, fieldKey: string) => {
    setSelectedByModel((prev) => {
      const current = prev[targetModel] || []
      const next = current.includes(fieldKey)
        ? current.filter((k) => k !== fieldKey)
        : [...current, fieldKey]
      return { ...prev, [targetModel]: next }
    })
  }

  const isFieldSelected = (targetModel: string, fieldKey: string) =>
    (selectedByModel[targetModel] || []).includes(fieldKey)

  const totalSelected = useMemo(
    () => Object.values(selectedByModel).reduce((sum, fields) => sum + fields.length, 0),
    [selectedByModel]
  )

  const isCurrentOnlySelected = useMemo(() => {
    const current = selectedByModel[currentModel.name] || []
    if (current.length !== currentModelFieldKeys.length) return false
    return referenceModels.every((m) => (selectedByModel[m.name]?.length || 0) === 0)
  }, [selectedByModel, currentModel, currentModelFieldKeys, referenceModels])

  const isAllSelected = useMemo(() => {
    const current = selectedByModel[currentModel.name] || []
    if (current.length !== currentModelFieldKeys.length) return false
    return referenceModels.every(
      (m) => (selectedByModel[m.name]?.length || 0) === m.fields.length
    )
  }, [selectedByModel, currentModel, currentModelFieldKeys, referenceModels])

  /** "sample.donor." for the attributes of the model `depth` levels above this one, nothing for its own. */
  const pathPrefix = (depth: number) =>
    depth === 0 ? "" : [currentModel, ...referenceModels.slice(0, depth)].map((m) => `${m.name}.`).join("")

  const handleExport = async () => {
    const fields = [currentModel, ...referenceModels].flatMap((m, depth) =>
      (selectedByModel[m.name] ?? []).map((field) => pathPrefix(depth) + field)
    )
    if (fields.length === 0) return

    try {
      setExporting(true)
      await downloadRecordsTsv(projectId, modelName, {
        fields,
        filters: applyFilters ? activeFilters : undefined,
      })
      notify.success(`Exported ${fields.length} field${fields.length !== 1 ? "s" : ""} to TSV`)
      onOpenChange(false)
    } catch (error) {
      notify.error(error)
    } finally {
      setExporting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !exporting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="size-5" />
            Export records to TSV
          </DialogTitle>
          <DialogDescription>
            Select the fields you want to include in the exported file.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={selectCurrentOnly} disabled={isCurrentOnlySelected}>
            Current Only
          </Button>
          <Button variant="outline" size="sm" onClick={selectAll} disabled={isAllSelected}>
            All Fields
          </Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value={currentModel.name} className="gap-2">
              {currentModel.name}
              {(selectedByModel[currentModel.name]?.length ?? 0) > 0 && (
                <Badge variant="secondary" className="ml-1">
                  {selectedByModel[currentModel.name]?.length}
                </Badge>
              )}
            </TabsTrigger>
            {referenceModels.map((m) => (
              <TabsTrigger key={m.name} value={m.name} className="gap-2">
                <LinkIcon className="size-3" />
                {m.name}
                {(selectedByModel[m.name]?.length ?? 0) > 0 && (
                  <Badge variant="secondary" className="ml-1">
                    {selectedByModel[m.name]?.length}
                  </Badge>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          {[currentModel, ...referenceModels].map((model, depth) => (
            <TabsContent key={model.name} value={model.name}>
              <div className="grid grid-cols-2 gap-3 py-2">
                {model.fields.map((field) => (
                  <div key={field.key} className="flex items-start gap-2">
                    <Checkbox
                      id={`export-field-${model.name}-${field.key}`}
                      checked={isFieldSelected(model.name, field.key)}
                      onCheckedChange={() => toggleField(model.name, field.key)}
                    />
                    <label
                      htmlFor={`export-field-${model.name}-${field.key}`}
                      className="cursor-pointer text-sm"
                    >
                      <span className="font-medium">{field.key}</span>
                      {field.description && (
                        <span className="block text-xs text-muted-foreground">{field.description}</span>
                      )}
                    </label>
                  </div>
                ))}
                {depth === 0 && hasReference && (
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id={`export-field-${model.name}-reference_id`}
                      checked={isFieldSelected(model.name, "reference_id")}
                      onCheckedChange={() => toggleField(model.name, "reference_id")}
                    />
                    <label
                      htmlFor={`export-field-${model.name}-reference_id`}
                      className="cursor-pointer text-sm font-medium"
                    >
                      Reference ID
                    </label>
                  </div>
                )}
                {model.fields.length === 0 && (
                  <p className="col-span-2 text-sm text-muted-foreground text-center py-4">
                    No fields available for this model
                  </p>
                )}
              </div>
              {depth > 0 && (
                <p className="text-xs text-muted-foreground pt-1">
                  Exported with dot-notation path: {pathPrefix(depth)}field
                </p>
              )}
            </TabsContent>
          ))}
        </Tabs>

        <div className="flex items-center justify-between border-t pt-4">
          <p className="text-sm text-muted-foreground">
            {totalSelected > 0 ? (
              <>
                <span className="font-medium text-foreground">{totalSelected}</span> field
                {totalSelected !== 1 ? "s" : ""} selected
              </>
            ) : (
              "No fields selected"
            )}
          </p>
          <div className="flex items-center gap-2">
            <Checkbox
              id="apply-filters-export"
              checked={applyFilters}
              onCheckedChange={(next) => setApplyFilters(Boolean(next))}
              disabled={!activeFilters || Object.keys(activeFilters).length === 0}
            />
            <Label htmlFor="apply-filters-export" className="cursor-pointer text-sm">
              Apply current filters
            </Label>
          </div>
        </div>

        <DialogFooter>
          <Button
            onClick={() => void handleExport()}
            disabled={totalSelected === 0 || exporting}
          >
            {exporting ? (
              <>
                <Loader2 className="size-4 mr-2 animate-spin" />
                Exporting...
              </>
            ) : (
              <>
                <Download className="size-4 mr-2" />
                Export TSV
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
