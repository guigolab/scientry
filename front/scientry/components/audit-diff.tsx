"use client"

interface AuditDiffProps {
  previous: Record<string, any> | null
  current: Record<string, any> | null
}

interface DiffValue {
  type: "added" | "removed" | "modified" | "unchanged"
  value?: any
  oldValue?: any
  newValue?: any
}

function formatValue(value: any): string {
  if (value === null || value === undefined) return "null"
  if (typeof value === "object") return JSON.stringify(value, null, 2)
  return String(value)
}

function compareValues(oldVal: any, newVal: any): DiffValue {
  if (oldVal === undefined && newVal !== undefined) {
    return { type: "added", value: newVal }
  }
  if (oldVal !== undefined && newVal === undefined) {
    return { type: "removed", value: oldVal }
  }
  if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
    return { type: "modified", oldValue: oldVal, newValue: newVal }
  }
  return { type: "unchanged", value: oldVal }
}

export function AuditDiff({ previous, current }: AuditDiffProps) {
  const diff: Record<string, DiffValue> = {}
  const allKeys = new Set([...Object.keys(previous || {}), ...Object.keys(current || {})])

  allKeys.forEach((key) => {
    const oldVal = previous?.[key]
    const newVal = current?.[key]
    const diffValue = compareValues(oldVal, newVal)
    if (diffValue.type !== "unchanged") {
      diff[key] = diffValue
    }
  })

  if (!previous && !current) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <p>No changes to display</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {Object.entries(diff).map(([key, value]) => (
        <div key={key} className="flex flex-col gap-3 p-4 rounded-lg border border-border bg-card">
          <div className="font-semibold text-sm text-foreground">{key}</div>
          <div className="flex flex-col gap-3">
            {value.type === "added" && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-green-500" />
                  <span className="text-sm font-medium text-green-600 dark:text-green-400">Added</span>
                </div>
                <pre className="p-3 bg-muted/50 rounded-md text-xs overflow-x-auto border border-green-500/20">
                  {formatValue(value.value)}
                </pre>
              </div>
            )}
            {value.type === "removed" && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-red-500" />
                  <span className="text-sm font-medium text-red-600 dark:text-red-400">Removed</span>
                </div>
                <pre className="p-3 bg-muted/50 rounded-md text-xs overflow-x-auto border border-red-500/20 line-through">
                  {formatValue(value.value)}
                </pre>
              </div>
            )}
            {value.type === "modified" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-red-500" />
                    <span className="text-sm font-medium text-red-600 dark:text-red-400">Old Value</span>
                  </div>
                  <pre className="p-3 bg-muted/50 rounded-md text-xs overflow-x-auto border border-red-500/20">
                    {formatValue(value.oldValue)}
                  </pre>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-green-500" />
                    <span className="text-sm font-medium text-green-600 dark:text-green-400">New Value</span>
                  </div>
                  <pre className="p-3 bg-muted/50 rounded-md text-xs overflow-x-auto border border-green-500/20">
                    {formatValue(value.newValue)}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}



