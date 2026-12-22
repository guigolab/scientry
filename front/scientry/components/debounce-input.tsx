"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2 } from "lucide-react"

interface DebounceInputProps {
  value: string
  onChange: (value: string) => void
  label?: string
  placeholder?: string
  rules?: Array<(value: string) => true | string>
  loading?: boolean
  icon?: React.ReactNode
}

export function DebounceInput({
  value,
  onChange,
  label,
  placeholder,
  rules = [],
  loading = false,
  icon,
}: DebounceInputProps) {
  const [localValue, setLocalValue] = useState(value)
  const [error, setError] = useState<string>("")
  const id = useId()

  useEffect(() => {
    setLocalValue(value)
  }, [value])

  // Latest callbacks/rules in refs so callers may pass fresh references on every render
  // without re-arming the debounce timer (which used to loop with the parent's setState).
  const latest = useRef({ onChange, rules, value })
  useEffect(() => {
    latest.current = { onChange, rules, value }
  })

  useEffect(() => {
    const timer = setTimeout(() => {
      const { onChange: emit, rules: currentRules, value: currentValue } = latest.current
      for (const rule of currentRules) {
        const result = rule(localValue)
        if (result !== true) {
          setError(typeof result === "string" ? result : "Invalid value")
          return
        }
      }
      setError("")
      if (localValue !== currentValue) emit(localValue)
    }, 350)

    return () => clearTimeout(timer)
  }, [localValue])

  return (
    <div className="flex flex-col gap-2 w-full">
      {label && (
        <Label htmlFor={id} className="text-sm font-semibold">
          {label}
        </Label>
      )}
      <div className="relative">
        {icon && <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{icon}</div>}
        <Input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          value={localValue}
          onChange={(e) => setLocalValue(e.target.value)}
          placeholder={placeholder}
          className={icon ? "pl-9" : ""}
          // Never disable while validating: that dropped focus mid-typing. The spinner shows state.
          aria-busy={loading || undefined}
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          </div>
        )}
      </div>
      {error && (
        <small id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </small>
      )}
    </div>
  )
}
