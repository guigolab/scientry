import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** Bordered work area with a condensed-caps title row; the Lab Tape replacement for stacked Cards. */
export function Panel({
  title,
  hint,
  actions,
  className,
  children,
}: {
  title: ReactNode
  hint?: ReactNode
  actions?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={cn("min-w-0 rounded-xl border border-border bg-card", className)}>
      <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-[0.1em] [font-stretch:78%]">{title}</h2>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}
