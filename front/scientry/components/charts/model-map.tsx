"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowRight } from "lucide-react"
import { Tape } from "@/components/tape"
import { layoutTree, lineageOf, type TapeColor } from "@/lib/tape"
import { cn } from "@/lib/utils"

export interface MapModel {
  name: string
  parent?: string
  records: number
  attributes: number
  description?: string
  idFormat: string
  color: TapeColor
  href: string
}

const NODE_HALF = 26 // half the node's height (tape + meta line), where edges attach

/**
 * The project's models as a top-down tree of tapes. Hovering (or `focus` from the model list) traces
 * the lineage and dims everything else; click pins a model, double-click opens it.
 */
export function ModelMap({
  models,
  focus,
  onFocusChange,
}: {
  models: MapModel[]
  focus: string | null
  onFocusChange: (name: string | null) => void
}) {
  const router = useRouter()
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const nodes = useMemo(() => models.map((m) => ({ name: m.name, parent: m.parent })), [models])
  const layout = useMemo(() => layoutTree(nodes), [nodes])
  const active = focus ?? pinned
  const lit = useMemo(() => (active ? lineageOf(nodes, active) : null), [nodes, active])
  const byName = useMemo(() => new Map(models.map((m) => [m.name, m])), [models])
  const activeModel = active ? byName.get(active) : undefined

  const compact = (size?.w ?? 800) < 560
  const xy = (name: string) => {
    const { depth, slot } = layout.pos[name]
    const w = size?.w ?? 0
    const h = size?.h ?? 0
    const pad = compact ? 56 : 80
    return {
      x: pad + ((slot + 0.5) / layout.slots) * (w - 2 * pad),
      y: layout.maxDepth ? 44 + (depth / layout.maxDepth) * (h - 100) : h / 2,
    }
  }

  // The tip card goes in the corner quadrant holding the fewest models, so it rarely covers one.
  const tipCorner = () => {
    const corners = [
      { cls: "right-3 bottom-3", right: true, bottom: true },
      { cls: "left-3 bottom-3", right: false, bottom: true },
      { cls: "right-3 top-3", right: true, bottom: false },
      { cls: "left-3 top-3", right: false, bottom: false },
    ]
    const crowd = (c: (typeof corners)[number]) =>
      models.filter((m) => {
        const p = xy(m.name)
        return p.x > (size?.w ?? 0) / 2 === c.right && p.y > (size?.h ?? 0) / 2 === c.bottom
      }).length
    return corners.reduce((best, c) => (crowd(c) < crowd(best) ? c : best)).cls
  }

  return (
    <div ref={ref} className="relative h-[380px] overflow-hidden sm:h-[440px]" onMouseLeave={() => onFocusChange(null)}>
      {size && (
        <>
          <svg className="absolute inset-0 size-full" aria-hidden>
            {models
              .filter((m) => m.parent && byName.has(m.parent))
              .map((m) => {
                const a = xy(m.parent!)
                const b = xy(m.name)
                const ay = a.y + NODE_HALF
                const by = b.y - NODE_HALF
                const mid = (ay + by) / 2
                return (
                  <path
                    key={m.name}
                    d={`M${a.x} ${ay} C ${a.x} ${mid}, ${b.x} ${mid}, ${b.x} ${by}`}
                    pathLength={1}
                    fill="none"
                    stroke={`var(--tape-${byName.get(m.parent!)!.color})`}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeDasharray={1}
                    strokeDashoffset={1}
                    className={cn("transition-opacity duration-300", lit && !lit.has(m.name) && "opacity-15")}
                    style={{
                      animation: `edge-draw 0.9s var(--ease-out-expo) ${200 + layout.pos[m.name].depth * 120}ms forwards`,
                    }}
                  />
                )
              })}
          </svg>
          {models.map((m, i) => {
            const { x, y } = xy(m.name)
            return (
              <button
                key={m.name}
                type="button"
                aria-pressed={pinned === m.name}
                aria-label={`${m.name}, ${m.records} records. Click to pin, double-click to open.`}
                onMouseEnter={() => onFocusChange(m.name)}
                onFocus={() => onFocusChange(m.name)}
                onBlur={() => onFocusChange(null)}
                onClick={() => setPinned((p) => (p === m.name ? null : m.name))}
                onDoubleClick={() => router.push(m.href)}
                className={cn(
                  "absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 rounded-md outline-none transition-[opacity,transform,filter] duration-300 ease-[var(--ease-out-expo)] focus-visible:ring-2 focus-visible:ring-ring",
                  lit && !lit.has(m.name) && "opacity-20",
                  active === m.name && "scale-105 drop-shadow-[0_8px_14px_rgba(25,32,33,0.22)]"
                )}
                style={{ left: x, top: y }}
              >
                <Tape color={m.color} size={compact ? "md" : "lg"} unroll={i}>
                  {m.name}
                </Tape>
                {!compact && (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {m.records.toLocaleString()} rec · {m.attributes} attr
                  </span>
                )}
              </button>
            )
          })}
        </>
      )}
      {activeModel && size && (
        <div
          className={cn(
            "absolute flex w-64 animate-in flex-col gap-2 rounded-lg border border-border bg-popover p-3 text-sm shadow-lg fade-in-0",
            tipCorner()
          )}
        >
          <Tape color={activeModel.color} size="sm" className="self-start">
            {activeModel.name}
          </Tape>
          {activeModel.description && <p className="text-xs text-muted-foreground">{activeModel.description}</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-muted-foreground">Parent</dt>
            <dd>{activeModel.parent ?? "—"}</dd>
            <dt className="text-muted-foreground">Children</dt>
            <dd>{models.filter((m) => m.parent === activeModel.name).map((m) => m.name).join(", ") || "—"}</dd>
            <dt className="text-muted-foreground">ID</dt>
            <dd className="font-mono break-all">{activeModel.idFormat}</dd>
          </dl>
          <Link
            href={`${activeModel.href}/records`}
            className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Open {activeModel.records.toLocaleString()} records <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      )}
    </div>
  )
}
