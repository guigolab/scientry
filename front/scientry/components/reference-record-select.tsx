"use client"

import { useEffect, useState } from "react"
import { Check, ChevronsUpDown, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { getRecords } from "@/lib/api"
import { notify } from "@/lib/notify"
import { useDebouncedValue } from "@/hooks/use-debounced-value"

interface ReferenceRecordSelectProps {
  projectId: string
  /** Name of the reference model to search records in. */
  modelName: string
  value: string | undefined
  onChange: (itemId: string | undefined) => void
  placeholder?: string
  disabled?: boolean
  className?: string
}

/**
 * Autocomplete over a reference model's records by `item_id`, backed by the records list
 * endpoint's built-in `filter` param (case-insensitive contains/exact match on `item_id`).
 * Used for both the record form's reference selector and the reference-id filter builder.
 */
export function ReferenceRecordSelect({
  projectId,
  modelName,
  value,
  onChange,
  placeholder,
  disabled,
  className,
}: ReferenceRecordSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const debouncedQuery = useDebouncedValue(query, 300)
  const [options, setOptions] = useState<string[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open || !modelName) return
    let cancelled = false
    setLoading(true)
    getRecords(projectId, modelName, { filter: debouncedQuery, limit: 20 })
      .then((data) => {
        if (cancelled) return
        setOptions((data.data || []).map((r) => r.item_id))
      })
      .catch((error) => {
        if (cancelled) return
        notify.error(error)
        setOptions([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [projectId, modelName, debouncedQuery, open])

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setQuery("")
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-label={placeholder || "Select a record..."}
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "w-full justify-between font-normal",
            !value && "text-muted-foreground",
            className
          )}
        >
          <span className="truncate">{value || placeholder || "Select a record..."}</span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-2" align="start">
        <Input
          autoFocus
          placeholder="Type to search..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mb-2"
        />
        <div className="max-h-56 overflow-y-auto space-y-0.5">
          {loading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            </div>
          ) : options.length === 0 ? (
            <p className="px-2 py-4 text-sm text-muted-foreground text-center">
              No records found
            </p>
          ) : (
            options.map((itemId) => (
              <button
                key={itemId}
                type="button"
                onClick={() => {
                  onChange(itemId)
                  setOpen(false)
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-left hover:bg-accent hover:text-accent-foreground",
                  value === itemId && "bg-accent"
                )}
              >
                <Check className={cn("size-4", value === itemId ? "opacity-100" : "opacity-0")} />
                <span className="truncate">{itemId}</span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
