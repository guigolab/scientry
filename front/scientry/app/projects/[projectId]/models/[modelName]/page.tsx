"use client"

import { useEffect, useState, useMemo } from "react"
import { useParams, useRouter, notFound } from "next/navigation"
import dynamic from "next/dynamic"
import useSWR from "swr"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { List, Link as LinkIcon, GitBranch, Network, Hand, ChartLine, BarChart3, PieChart as PieChartIcon, ChevronRight, Copy } from "lucide-react"
import { getModelFieldStats, type ResearchFilter } from "@/lib/api"
import { projectLookupKey, projectLookupFetcher } from "@/lib/swr-config"
import { notify } from "@/lib/notify"
import { bucketStatsByMonth, toDistribution } from "@/lib/chart-utils"
import { ChartCard } from "@/components/charts/chart-card"
import { useProject } from "@/contexts/project-context"
import { Gated } from "@/components/gated"
import Link from "next/link"
import { seg } from "@/lib/url"

// recharts renders fine server-side; splitting it into its own chunk still avoids shipping it
// on every model-detail load when there's nothing to chart yet (see the empty state below).
const chartSkeleton = <Skeleton className="h-[350px] w-full rounded-lg" />
const TrendChart = dynamic(
  () => import("@/components/charts/trend-chart").then((m) => m.TrendChart),
  { loading: () => chartSkeleton }
)
const DistributionChart = dynamic(
  () => import("@/components/charts/distribution-chart").then((m) => m.DistributionChart),
  { loading: () => chartSkeleton }
)

const ARCHIVED_REASON = "This project is archived and read-only"

export default function ModelDetailsPage() {
  const params = useParams()
  const router = useRouter()
  const projectId = params.projectId as string
  const modelName = params.modelName as string
  const {
    schema: projectSchema,
    isArchived,
    canEditData,
    loading: schemaLoading,
  } = useProject()

  const [selectedField, setSelectedField] = useState<string | null>(null)
  const [fieldStats, setFieldStats] = useState<Record<string, number>>({})
  const [fieldStatsLoading, setFieldStatsLoading] = useState(false)
  const [distributionVariant, setDistributionVariant] = useState<"bar" | "pie">("bar")

  const decodedModelName = decodeURIComponent(modelName)

  const currentModel = useMemo(() => {
    if (!projectSchema) return null
    return (
      projectSchema.models.find((m) => m.name === decodedModelName) ||
      projectSchema.models.find(
        (m) => m.name.toLowerCase() === decodedModelName.toLowerCase()
      ) ||
      null
    )
  }, [projectSchema, decodedModelName])

  // Shared with the model layout's nav badge via the same SWR key — reuses the cached response
  // instead of re-fetching project-wide record counts on every model page mount.
  const { data: projectLookup } = useSWR(
    projectId ? projectLookupKey(projectId) : null,
    projectLookupFetcher
  )
  const totalRecords = (currentModel && projectLookup?.[currentModel.name]) || 0

  const fields = useMemo(() => currentModel?.fields || [], [currentModel])
  const idFormat = currentModel?.id_format || []
  const referenceModel = currentModel?.reference_model

  // Find reference model
  const refModel = useMemo(() => {
    if (!referenceModel || !projectSchema) return null
    return projectSchema.models.find((m) => m.name === referenceModel) || null
  }, [referenceModel, projectSchema])

  // Find child models (models that reference this model)
  const relatedModels = useMemo(() => {
    if (!projectSchema) return []
    if (!currentModel) return []
    return projectSchema.models.filter((model) => model.reference_model === currentModel.name)
  }, [projectSchema, currentModel])

  // Get visualizable fields (select and date types)
  const visualizableFields = useMemo(() => {
    return fields
      .filter((field: ResearchFilter) => field.type === "select" || field.type === "date")
      .map((field: ResearchFilter) => ({
        key: field.key,
        label: field.key,
        type: field.type,
      }))
  }, [fields])

  const idFormula = idFormat.length > 0 ? idFormat.map((key) => `{${key}}`).join("_") : ""

  const copyTsvHeader = async () => {
    try {
      await navigator.clipboard.writeText(fields.map((f) => f.key).join("\t"))
      notify.success("TSV header copied")
    } catch (error) {
      notify.error(error)
    }
  }

  // Load field stats when selected field changes
  useEffect(() => {
    if (!selectedField || !projectId || !modelName) {
      setFieldStats({})
      return
    }
    let cancelled = false
    setFieldStatsLoading(true)
    getModelFieldStats(projectId, modelName, selectedField)
      .then((stats) => {
        if (!cancelled) setFieldStats(stats)
      })
      .catch((error) => {
        if (!cancelled) {
          notify.error(error)
          setFieldStats({})
        }
      })
      .finally(() => {
        if (!cancelled) setFieldStatsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedField, projectId, modelName])

  // Auto-select first visualizable field
  useEffect(() => {
    if (currentModel && visualizableFields.length > 0 && !selectedField) {
      setSelectedField(visualizableFields[0].key)
    }
  }, [currentModel, visualizableFields, selectedField])

  const selectedFieldType = useMemo(
    () => visualizableFields.find((f) => f.key === selectedField)?.type,
    [visualizableFields, selectedField]
  )

  const monthlyTrend = useMemo(
    () => (selectedFieldType === "date" ? bucketStatsByMonth(fieldStats) : []),
    [selectedFieldType, fieldStats]
  )

  const distribution = useMemo(
    () => (selectedFieldType === "select" ? toDistribution(fieldStats) : []),
    [selectedFieldType, fieldStats]
  )

  const navigateToRecords = () => {
    router.push(`/projects/${seg(projectId)}/models/${modelName}/records`)
  }

  if (schemaLoading) {
    return (
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Skeleton className="h-96 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    )
  }

  if (!currentModel) {
    notFound()
  }

  return (
    <div className="space-y-6">
      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        {/* Left Column: Attributes & Relationships */}
        <div className="min-w-0 flex flex-col gap-6">
          {/* Attributes */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-3">
                  <List className="size-6 text-primary" />
                  Attributes
                </CardTitle>
                {fields.length > 0 && (
                  <Button variant="outline" size="sm" onClick={copyTsvHeader}>
                    <Copy aria-hidden />
                    Copy TSV header
                  </Button>
                )}
              </div>
              {idFormula && (
                <p className="text-sm text-muted-foreground">
                  Record ID format:{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                    {idFormula}
                  </code>
                </p>
              )}
            </CardHeader>
            <CardContent>
              {fields.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
                  <List className="size-12" aria-hidden />
                  <p className="text-sm">No attributes defined</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Details</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {fields.map((field) => {
                        const isIdField = idFormat.includes(field.key)
                        return (
                          <TableRow key={field.key}>
                            <TableCell className="align-top">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-sm font-medium">{field.key}</span>
                                {isIdField && <Badge variant="outline">ID</Badge>}
                                {field.required && !isIdField && <Badge variant="secondary">Required</Badge>}
                              </div>
                            </TableCell>
                            <TableCell className="align-top text-sm text-muted-foreground">
                              {field.type}
                              {field.multi ? " (multiple)" : ""}
                            </TableCell>
                            <TableCell className="align-top whitespace-normal">
                              <div className="space-y-1.5 text-sm">
                                {field.description && <p className="text-muted-foreground">{field.description}</p>}
                                {field.choices && field.choices.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {field.choices.map((choice) => (
                                      <Badge key={choice} variant="outline">
                                        {choice}
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                                {field.regex && (
                                  <code className="block rounded bg-muted p-1.5 text-xs">{field.regex}</code>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Reference Model Card */}
          {refModel && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-3">
                  <LinkIcon className="size-6 text-primary" />
                  Reference Model
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Button asChild variant="outline" className="w-full group">
                  <Link href={`/projects/${seg(projectId)}/models/${encodeURIComponent(refModel.name)}`}>
                    <span>{refModel.name}</span>
                    <ChevronRight className="ml-2 size-4 transition-transform group-hover:translate-x-1" aria-hidden />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Child Models Card */}
          {relatedModels.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-3">
                  <GitBranch className="size-6 text-primary" />
                  Child Models
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {relatedModels.map((model) => (
                    <Button key={model.name} asChild variant="outline" className="w-full group">
                      <Link href={`/projects/${seg(projectId)}/models/${encodeURIComponent(model.name)}`}>
                        <span>{model.name}</span>
                        <ChevronRight className="ml-2 size-4 transition-transform group-hover:translate-x-1" aria-hidden />
                      </Link>
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Empty Relationships State */}
          {!refModel && relatedModels.length === 0 && (
            <Card>
              <CardContent className="py-6">
                <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                    <Network className="size-8" />
                  </div>
                  <h4 className="text-lg font-semibold text-foreground">No Relationships</h4>
                  <p className="text-sm">
                    This model is standalone with no parent or child models
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right Column: Charts & Data Visualization */}
        <div className="min-w-0 flex flex-col gap-6">
          {/* Data Distribution Chart */}
          {totalRecords > 0 && visualizableFields.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-3">
                  <ChartLine className="size-6 text-primary" />
                  Data Distribution
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Select value={selectedField || ""} onValueChange={setSelectedField}>
                    <SelectTrigger className="sm:max-w-xs">
                      <SelectValue placeholder="Select field to visualize" />
                    </SelectTrigger>
                    <SelectContent>
                      {visualizableFields.map((field) => (
                        <SelectItem key={field.key} value={field.key}>
                          {field.label} ({field.type})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedFieldType === "select" && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant={distributionVariant === "bar" ? "secondary" : "ghost"}
                        size="sm"
                        onClick={() => setDistributionVariant("bar")}
                      >
                        <BarChart3 className="size-4 mr-2" />
                        Bar
                      </Button>
                      <Button
                        variant={distributionVariant === "pie" ? "secondary" : "ghost"}
                        size="sm"
                        onClick={() => setDistributionVariant("pie")}
                      >
                        <PieChartIcon className="size-4 mr-2" />
                        Pie
                      </Button>
                    </div>
                  )}
                </div>
                {!selectedField ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                    <Hand className="size-12 mb-3 text-primary" />
                    <p className="text-sm">Select a field above to visualize data distribution</p>
                  </div>
                ) : fieldStatsLoading ? (
                  <Skeleton className="h-[350px] w-full rounded-lg" />
                ) : selectedFieldType === "date" ? (
                  monthlyTrend.length > 0 ? (
                    <ChartCard
                      title={`${selectedField} — monthly trend`}
                      filename={`${modelName}-${selectedField}-trend.png`}
                    >
                      <TrendChart data={monthlyTrend} label={selectedField} />
                    </ChartCard>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                      <ChartLine className="size-12 mb-3" />
                      <p className="text-sm">No dated records for this field yet</p>
                    </div>
                  )
                ) : distribution.length > 0 ? (
                  <ChartCard
                    title={`${selectedField} — distribution`}
                    filename={`${modelName}-${selectedField}-distribution.png`}
                  >
                    <DistributionChart data={distribution} label={selectedField} variant={distributionVariant} />
                  </ChartCard>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                    <ChartLine className="size-12 mb-3" />
                    <p className="text-sm">No data for this field yet</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="py-6">
                <div className="flex flex-col items-center gap-4 py-12 text-center">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-muted">
                    <ChartLine className="size-10" />
                  </div>
                  <h3 className="text-lg font-semibold">No Activity Data</h3>
                  <p className="text-muted-foreground max-w-md">
                    Start adding records to see creation trends and analytics over time
                  </p>
                  <Gated
                    allowed={canEditData}
                    disabledReason={isArchived ? ARCHIVED_REASON : null}
                  >
                    <Button onClick={navigateToRecords}>
                      Add First Record
                    </Button>
                  </Gated>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
