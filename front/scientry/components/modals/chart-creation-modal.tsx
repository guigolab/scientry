"use client"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Loader2, ChartBar } from "lucide-react"
import { getModelFieldStats } from "@/lib/api"
import { notify } from "@/lib/notify"

export type AdHocChartType = "line" | "bar" | "pie" | "doughnut"

export interface AdHocChart {
  id: string
  field: string
  fieldType: string
  chartType: AdHocChartType
  respectFilters: boolean
  stats: Record<string, number>
}

interface FieldOption {
  key: string
  label: string
  type: string
}

interface ChartCreationModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  modelName: string
  fields: FieldOption[]
  filterParams: Record<string, unknown>
  hasActiveFilters: boolean
  onCreate: (chart: AdHocChart) => void
}

export function ChartCreationModal({
  open,
  onOpenChange,
  projectId,
  modelName,
  fields,
  filterParams,
  hasActiveFilters,
  onCreate,
}: ChartCreationModalProps) {
  const [selectedField, setSelectedField] = useState<string>("")
  const [chartType, setChartType] = useState<AdHocChartType>("bar")
  const [respectFilters, setRespectFilters] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const selectedFieldMeta = fields.find((f) => f.key === selectedField)
  const isDateField = selectedFieldMeta?.type === "date"
  const effectiveChartType: AdHocChartType = isDateField ? "line" : chartType

  const reset = () => {
    setSelectedField("")
    setChartType("bar")
    setRespectFilters(true)
  }

  const handleOpenChange = (next: boolean) => {
    if (!next) reset()
    onOpenChange(next)
  }

  const handleSubmit = async () => {
    if (!selectedField) return
    setSubmitting(true)
    try {
      const stats = await getModelFieldStats(
        projectId,
        modelName,
        selectedField,
        respectFilters ? filterParams : {}
      )
      onCreate({
        id: `${selectedField}-${Date.now()}`,
        field: selectedField,
        fieldType: selectedFieldMeta?.type || "text",
        chartType: effectiveChartType,
        respectFilters,
        stats,
      })
      notify.success("Chart added")
      handleOpenChange(false)
    } catch (error) {
      notify.error(error)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ChartBar className="size-5 text-primary" />
            Create Chart
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Target field</Label>
            <Select value={selectedField} onValueChange={setSelectedField}>
              <SelectTrigger aria-label="Target field">
                <SelectValue placeholder="Select a field" />
              </SelectTrigger>
              <SelectContent>
                {fields.map((field) => (
                  <SelectItem key={field.key} value={field.key}>
                    {field.label} ({field.type})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Chart type</Label>
            {isDateField ? (
              <p className="text-sm text-muted-foreground">
                Date fields are always rendered as a monthly trend line.
              </p>
            ) : (
              <Select value={chartType} onValueChange={(v) => setChartType(v as AdHocChartType)}>
                <SelectTrigger aria-label="Chart type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bar">Bar</SelectItem>
                  <SelectItem value="pie">Pie</SelectItem>
                  <SelectItem value="doughnut">Doughnut</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="respect-filters"
              checked={respectFilters}
              disabled={!hasActiveFilters}
              onCheckedChange={(checked) => setRespectFilters(checked === true)}
            />
            <Label htmlFor="respect-filters" className="cursor-pointer font-normal">
              Respect active filters{!hasActiveFilters && " (none active)"}
            </Label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!selectedField || submitting}>
            {submitting && <Loader2 className="size-4 mr-2 animate-spin" />}
            Generate Chart
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
