"use client"

import { useEffect, useRef, useState, useMemo } from "react"
import * as d3 from "d3"

interface ModelNode {
  name: string
  refModel?: string
  counts: number
}

interface FlowNode {
  id: string
  name: string
  count: number
  level: number
  x: number
  y: number
  radius: number
}

interface FlowLink {
  source: FlowNode
  target: FlowNode
  value: number
}

interface ModelRelationshipGraphProps {
  models: ModelNode[]
  onNodeClick?: (modelName: string) => void
}

/**
 * Force-directed circle-packing view of model reference relationships (parent -> child edges,
 * node size log-scaled by record count). Despite the historical filename this predates,
 * it is not a Sankey diagram — see `ModelTreeView` for a hierarchical alternative layout
 * (the project page offers a Graph / Tree toggle between the two).
 */
export function ModelRelationshipGraph({ models, onNodeClick }: ModelRelationshipGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(800)
  const [height, setHeight] = useState(500)

  // Build hierarchy levels
  const nodes = useMemo<FlowNode[]>(() => {
    const nodeMap = new Map<string, FlowNode>()
    const levels: FlowNode[][] = []

    // First pass: create all nodes
    models.forEach((model) => {
      if (!nodeMap.has(model.name)) {
        nodeMap.set(model.name, {
          id: model.name,
          name: model.name,
          count: model.counts,
          level: 0,
          x: 0,
          y: 0,
          radius: 0,
        })
      }

      if (model.refModel && !nodeMap.has(model.refModel)) {
        const refModel = models.find((m) => m.name === model.refModel)
        nodeMap.set(model.refModel, {
          id: model.refModel,
          name: model.refModel,
          count: refModel?.counts || 0,
          level: 0,
          x: 0,
          y: 0,
          radius: 0,
        })
      }
    })

    // Build levels
    const processed = new Set<string>()
    const rootNodes = Array.from(nodeMap.values()).filter((n) => {
      const model = models.find((m) => m.name === n.id)
      return !model?.refModel
    })

    if (rootNodes.length > 0) {
      levels.push(rootNodes)
      rootNodes.forEach((n) => {
        n.level = 0
        processed.add(n.id)
      })
    }

    let currentLevel = 0
    while (processed.size < nodeMap.size && currentLevel < 10) {
      const nextLevel: FlowNode[] = []
      Array.from(nodeMap.values()).forEach((node) => {
        if (!processed.has(node.id)) {
          const model = models.find((m) => m.name === node.id)
          if (model?.refModel && processed.has(model.refModel)) {
            const parent = nodeMap.get(model.refModel)
            if (parent && parent.level === currentLevel) {
              node.level = currentLevel + 1
              nextLevel.push(node)
              processed.add(node.id)
            }
          }
        }
      })
      if (nextLevel.length > 0) {
        levels.push(nextLevel)
      }
      currentLevel++
    }

    return Array.from(nodeMap.values())
  }, [models])

  const links = useMemo<FlowLink[]>(() => {
    const linkArray: FlowLink[] = []

    models.forEach((model) => {
      if (model.refModel) {
        const source = nodes.find((n) => n.id === model.refModel)
        const target = nodes.find((n) => n.id === model.name)

        if (source && target) {
          linkArray.push({
            source,
            target,
            value: model.counts || 1,
          })
        }
      }
    })

    return linkArray
  }, [models, nodes])

  const updateDimensions = () => {
    if (containerRef.current) {
      setWidth(Math.max(600, containerRef.current.clientWidth))
      // Account for labels at bottom (18px offset) and padding
      setHeight(Math.max(400, Math.min(800, nodes.length * 80 + 150)))
    }
  }

  const renderForceGraph = () => {
    if (!svgRef.current || nodes.length === 0) return

    const svg = d3.select(svgRef.current)
    svg.selectAll("*").remove()

    const margin = { top: 40, right: 40, bottom: 80, left: 40 }
    const innerWidth = width - margin.left - margin.right
    const innerHeight = height - margin.top - margin.bottom

    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`)

    // Group nodes by level
    const levels = new Map<number, FlowNode[]>()
    nodes.forEach((node) => {
      if (!levels.has(node.level)) {
        levels.set(node.level, [])
      }
      levels.get(node.level)!.push(node)
    })

    const maxLevel = Math.max(...Array.from(levels.keys()))
    const nodePadding = 30
    const labelOffset = 20

    // Create logarithmic scale for node radius
    const counts = nodes.map((n) => Math.max(1, n.count))
    const minCount = Math.min(...counts)
    const maxCount = Math.max(...counts)
    const radiusScale = d3.scaleLog().domain([minCount, maxCount]).range([15, 60]) // Min radius 15px, max radius 60px

    // Position nodes (circles are centered)
    levels.forEach((levelNodes, level) => {
      const x = (innerWidth / (maxLevel + 1)) * level
      const totalHeight =
        levelNodes.reduce((sum, n) => {
          const nodeRadius = radiusScale(Math.max(1, n.count))
          return sum + nodeRadius * 2 + labelOffset
        }, 0) +
        nodePadding * (levelNodes.length - 1)
      let y = (innerHeight - totalHeight) / 2

      levelNodes.forEach((node) => {
        const nodeRadius = radiusScale(Math.max(1, node.count))
        node.radius = nodeRadius
        node.x = x
        node.y = y + nodeRadius // y is center of circle
        y += nodeRadius * 2 + labelOffset + nodePadding
      })
    })

    // Color scale
    const colorScale = d3.scaleOrdinal<string>().domain(nodes.map((n) => n.id)).range(d3.schemeCategory10)

    // Fixed link width
    const fixedLinkWidth = 2

    // Draw links
    const link = g
      .append("g")
      .selectAll("path")
      .data(links)
      .enter()
      .append("path")
      .attr("d", (d: FlowLink) => {
        const sourceX = d.source.x + d.source.radius
        const sourceY = d.source.y
        const targetX = d.target.x - d.target.radius
        const targetY = d.target.y

        const controlX1 = sourceX + (targetX - sourceX) * 0.5
        const controlX2 = sourceX + (targetX - sourceX) * 0.5

        return `M ${sourceX} ${sourceY} C ${controlX1} ${sourceY}, ${controlX2} ${targetY}, ${targetX} ${targetY}`
      })
      .attr("stroke", (d: FlowLink) => colorScale(d.source.id))
      .attr("stroke-width", fixedLinkWidth)
      .attr("fill", "none")
      .attr("opacity", 0.5)
      .style("cursor", "pointer")
      .on("mouseover", function () {
        d3.select(this).attr("opacity", 0.8).attr("stroke-width", fixedLinkWidth * 1.5)
      })
      .on("mouseout", function () {
        d3.select(this).attr("opacity", 0.5).attr("stroke-width", fixedLinkWidth)
      })

    // Draw nodes
    const node = g
      .append("g")
      .selectAll("g")
      .data(nodes)
      .enter()
      .append("g")
      .style("cursor", "pointer")
      .on("click", (event: MouseEvent, d: FlowNode) => {
        if (onNodeClick) {
          onNodeClick(d.id)
        }
      })

    // Node circles
    node
      .append("circle")
      .attr("cx", (d: FlowNode) => d.x)
      .attr("cy", (d: FlowNode) => d.y)
      .attr("r", (d: FlowNode) => d.radius)
      .attr("fill", (d: FlowNode) => colorScale(d.id))
      .attr("stroke", "#fff")
      .attr("stroke-width", 2)
      .on("mouseover", function () {
        d3.select(this).attr("opacity", 0.8)
      })
      .on("mouseout", function () {
        d3.select(this).attr("opacity", 1)
      })

    // Node labels (below circle)
    node
      .append("text")
      .attr("x", (d: FlowNode) => d.x)
      .attr("y", (d: FlowNode) => d.y + d.radius + labelOffset)
      .attr("text-anchor", "middle")
      .attr("font-size", "11px")
      .attr("font-weight", "600")
      .attr("fill", "#333")
      .text((d: FlowNode) => d.name)

    // Node count badges (above circle)
    node
      .append("text")
      .attr("x", (d: FlowNode) => d.x)
      .attr("y", (d: FlowNode) => d.y - d.radius - 5)
      .attr("text-anchor", "middle")
      .attr("font-size", "10px")
      .attr("font-weight", "bold")
      .attr("fill", "#666")
      .text((d: FlowNode) => (d.count > 0 ? `(${d.count})` : ""))
  }

  useEffect(() => {
    updateDimensions()
  }, [nodes])

  useEffect(() => {
    if (nodes.length === 0) return

    renderForceGraph()

    const resizeObserver = new ResizeObserver(() => {
      updateDimensions()
      renderForceGraph()
    })

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current)
    }

    const handleResize = () => {
      updateDimensions()
      renderForceGraph()
    }

    window.addEventListener("resize", handleResize)

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener("resize", handleResize)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, nodes, links, onNodeClick])

  if (nodes.length === 0) {
    return (
      <div ref={containerRef} className="relationship-graph-container w-full h-full min-h-[400px] relative flex items-center justify-center">
        <div className="text-sm text-gray-600">No models available</div>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="relationship-graph-container w-full h-full min-h-[400px] relative">
      <svg ref={svgRef} width={width} height={height} className="w-full h-full" />
    </div>
  )
}
