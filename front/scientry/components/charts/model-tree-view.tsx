"use client"

import { useMemo, useRef } from "react"
import * as d3 from "d3"
import { Database, FileText, Image as ImageIcon, Link as LinkIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface ModelNode {
  name: string
  refModel?: string
  counts: number
  protocols?: number
  images?: number
}

interface HierarchyDatum {
  name: string
  reference_model?: string
  children?: HierarchyDatum[]
}

interface PositionedNode {
  name: string
  reference_model?: string
  x: number
  y: number
}

interface PositionedLink {
  source: PositionedNode
  target: PositionedNode
}

const CARD_WIDTH = 220
const CARD_HEIGHT = 92
const H_SPACING = 90
const V_SPACING = 28
const PADDING = 32

function buildHierarchy(models: ModelNode[]): HierarchyDatum {
  const map = new Map<string, HierarchyDatum>()
  models.forEach((m) => map.set(m.name, { name: m.name, reference_model: m.refModel, children: [] }))

  const roots: HierarchyDatum[] = []
  models.forEach((m) => {
    const node = map.get(m.name)!
    if (m.refModel && map.has(m.refModel)) {
      map.get(m.refModel)!.children!.push(node)
    } else {
      roots.push(node)
    }
  })

  if (roots.length === 1) return roots[0]
  return { name: "__root__", children: roots }
}

interface ModelTreeViewProps {
  models: ModelNode[]
  onNodeClick?: (modelName: string) => void
  activeModelName?: string
}

export function ModelTreeView({ models, onNodeClick, activeModelName }: ModelTreeViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  const modelByName = useMemo(() => new Map(models.map((m) => [m.name, m])), [models])

  const { nodes, links, width, height } = useMemo(() => {
    if (models.length === 0) {
      return { nodes: [] as PositionedNode[], links: [] as PositionedLink[], width: 0, height: 0 }
    }

    const root = d3.hierarchy<HierarchyDatum>(buildHierarchy(models))
    const layout = d3
      .tree<HierarchyDatum>()
      .nodeSize([CARD_HEIGHT + V_SPACING, CARD_WIDTH + H_SPACING])
      .separation((a, b) => (a.parent === b.parent ? 1 : 1.4))
    const treeData = layout(root)

    const rawNodes = treeData.descendants().filter((d) => d.data.name !== "__root__")

    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    rawNodes.forEach((n) => {
      minX = Math.min(minX, n.x)
      maxX = Math.max(maxX, n.x)
      minY = Math.min(minY, n.y)
      maxY = Math.max(maxY, n.y)
    })

    const positioned = rawNodes.map((n) => ({
      name: n.data.name,
      reference_model: n.data.reference_model,
      x: n.y - minY + PADDING, // depth -> horizontal
      y: n.x - minX + PADDING, // spread -> vertical
    }))

    const byName = new Map(positioned.map((n) => [n.name, n]))
    const treeLinks = treeData
      .links()
      .filter((l) => l.source.data.name !== "__root__" && l.target.data.name !== "__root__")
      .map((l) => ({
        source: byName.get(l.source.data.name)!,
        target: byName.get(l.target.data.name)!,
      }))

    return {
      nodes: positioned,
      links: treeLinks,
      width: maxY - minY + CARD_WIDTH + PADDING * 2,
      height: maxX - minX + CARD_HEIGHT + PADDING * 2,
    }
  }, [models])

  const linkGenerator = useMemo(
    () =>
      d3
        .linkHorizontal<PositionedLink, PositionedNode>()
        .x((d) => d.x)
        .y((d) => d.y),
    []
  )

  if (nodes.length === 0) {
    return (
      <div className="flex min-h-[400px] items-center justify-center text-sm text-muted-foreground">
        No models available
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-auto rounded-lg bg-muted/30 p-6"
      style={{ minHeight: 400, maxHeight: 600 }}
    >
      <div className="relative mx-auto" style={{ width, height }}>
        <svg width={width} height={height} className="absolute inset-0 pointer-events-none">
          {links.map((link, i) => {
            const source = { x: link.source.x + CARD_WIDTH, y: link.source.y + CARD_HEIGHT / 2 }
            const target = { x: link.target.x, y: link.target.y + CARD_HEIGHT / 2 }
            const d = linkGenerator({ source, target } as unknown as PositionedLink)
            return (
              <path
                key={i}
                d={d ?? undefined}
                fill="none"
                stroke="var(--color-chart-3, #65a5c9)"
                strokeWidth={2}
                opacity={0.6}
              />
            )
          })}
        </svg>

        {nodes.map((node) => {
          const model = modelByName.get(node.name)
          const isActive = node.name === activeModelName
          return (
            <button
              key={node.name}
              onClick={() => onNodeClick?.(node.name)}
              className={cn(
                "absolute text-left rounded-lg border-2 bg-card p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md",
                isActive ? "border-primary bg-primary/5" : "border-border"
              )}
              style={{ left: node.x, top: node.y, width: CARD_WIDTH, height: CARD_HEIGHT }}
            >
              <div className="flex items-center gap-2">
                {node.reference_model ? (
                  <LinkIcon className="size-4 text-blue-500 shrink-0" />
                ) : (
                  <Database className="size-4 text-primary shrink-0" />
                )}
                <span className="font-semibold truncate text-sm">{node.name}</span>
              </div>
              {node.reference_model && (
                <p className="text-xs text-muted-foreground mt-0.5 truncate">↩ {node.reference_model}</p>
              )}
              <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Database className="size-3" />
                  {model?.counts ?? 0}
                </span>
                {!!model?.protocols && (
                  <span className="flex items-center gap-1">
                    <FileText className="size-3" />
                    {model.protocols}
                  </span>
                )}
                {!!model?.images && (
                  <span className="flex items-center gap-1">
                    <ImageIcon className="size-3" />
                    {model.images}
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
