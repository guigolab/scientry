<template>
    <div class="sankey-container" ref="containerRef">
        <svg :width="width" :height="height" ref="svgRef"></svg>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import * as d3 from 'd3'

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
    width: number
    height: number
}

interface FlowLink {
    source: FlowNode
    target: FlowNode
    value: number
}

const props = defineProps<{
    models: ModelNode[]
    projectId: string
}>()

const emit = defineEmits<{
    (e: 'nodeClick', modelName: string): void
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const svgRef = ref<SVGSVGElement | null>(null)
const width = ref(800)
const height = ref(500)

// Build hierarchy levels
const nodes = computed<FlowNode[]>(() => {
    const nodeMap = new Map<string, FlowNode>()
    const levels: FlowNode[][] = []
    
    // First pass: create all nodes
    props.models.forEach(model => {
        if (!nodeMap.has(model.name)) {
            nodeMap.set(model.name, {
                id: model.name,
                name: model.name,
                count: model.counts,
                level: 0,
                x: 0,
                y: 0,
                width: 0,
                height: 0
            })
        }
        
        if (model.refModel && !nodeMap.has(model.refModel)) {
            const refModel = props.models.find(m => m.name === model.refModel)
            nodeMap.set(model.refModel, {
                id: model.refModel,
                name: model.refModel,
                count: refModel?.counts || 0,
                level: 0,
                x: 0,
                y: 0,
                width: 0,
                height: 0
            })
        }
    })
    
    // Build levels
    const processed = new Set<string>()
    const rootNodes = Array.from(nodeMap.values()).filter(n => {
        const model = props.models.find(m => m.name === n.id)
        return !model?.refModel
    })
    
    if (rootNodes.length > 0) {
        levels.push(rootNodes)
        rootNodes.forEach(n => {
            n.level = 0
            processed.add(n.id)
        })
    }
    
    let currentLevel = 0
    while (processed.size < nodeMap.size && currentLevel < 10) {
        const nextLevel: FlowNode[] = []
        Array.from(nodeMap.values()).forEach(node => {
            if (!processed.has(node.id)) {
                const model = props.models.find(m => m.name === node.id)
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
})

const links = computed<FlowLink[]>(() => {
    const linkArray: FlowLink[] = []
    
    props.models.forEach(model => {
        if (model.refModel) {
            const source = nodes.value.find(n => n.id === model.refModel)
            const target = nodes.value.find(n => n.id === model.name)
            
            if (source && target) {
                linkArray.push({
                    source,
                    target,
                    value: model.counts || 1
                })
            }
        }
    })
    
    return linkArray
})

function updateDimensions() {
    if (containerRef.value) {
        width.value = Math.max(600, containerRef.value.clientWidth)
        // Account for labels at bottom (18px offset) and padding
        height.value = Math.max(400, Math.min(800, nodes.value.length * 80 + 150))
    }
}

function renderSankey() {
    if (!svgRef.value || nodes.value.length === 0) return
    
    const svg = d3.select(svgRef.value)
    svg.selectAll('*').remove()
    
    const margin = { top: 40, right: 40, bottom: 80, left: 40 }
    const innerWidth = width.value - margin.left - margin.right
    const innerHeight = height.value - margin.top - margin.bottom
    
    const g = svg.append('g')
        .attr('transform', `translate(${margin.left},${margin.top})`)
    
    // Group nodes by level
    const levels = new Map<number, FlowNode[]>()
    nodes.value.forEach(node => {
        if (!levels.has(node.level)) {
            levels.set(node.level, [])
        }
        levels.get(node.level)!.push(node)
    })
    
    const maxLevel = Math.max(...Array.from(levels.keys()))
    const nodeWidth = 15
    const nodePadding = 20
    const labelOffset = 18
    
    // Create logarithmic scale for node heights
    const counts = nodes.value.map(n => Math.max(1, n.count))
    const minCount = Math.min(...counts)
    const maxCount = Math.max(...counts)
    const logScale = d3.scaleLog()
        .domain([minCount, maxCount])
        .range([30, 150]) // Min height 30px, max height 150px
    
    // Position nodes
    levels.forEach((levelNodes, level) => {
        const x = (innerWidth / (maxLevel + 1)) * level
        const totalHeight = levelNodes.reduce((sum, n) => {
            const nodeHeight = logScale(Math.max(1, n.count))
            return sum + nodeHeight + labelOffset
        }, 0) + nodePadding * (levelNodes.length - 1)
        let y = (innerHeight - totalHeight) / 2
        
        levelNodes.forEach(node => {
            const nodeHeight = logScale(Math.max(1, node.count))
            node.x = x
            node.y = y
            node.width = nodeWidth
            node.height = nodeHeight
            y += nodeHeight + labelOffset + nodePadding
        })
    })
    
    // Color scale
    const colorScale = d3.scaleOrdinal<string>()
        .domain(nodes.value.map(n => n.id))
        .range(d3.schemeCategory10)
    
    // Create logarithmic scale for link widths
    const linkValues = links.value.map(l => Math.max(1, l.value))
    const minLinkValue = linkValues.length > 0 ? Math.min(...linkValues) : 1
    const maxLinkValue = linkValues.length > 0 ? Math.max(...linkValues) : 1
    const linkWidthScale = d3.scaleLog()
        .domain([minLinkValue, maxLinkValue])
        .range([2, 12]) // Min width 2px, max width 12px
    
    // Draw links
    const link = g.append('g')
        .selectAll('path')
        .data(links.value)
        .enter()
        .append('path')
        .attr('d', (d: FlowLink) => {
            const sourceX = d.source.x + d.source.width
            const sourceY = d.source.y + d.source.height / 2
            const targetX = d.target.x
            const targetY = d.target.y + d.target.height / 2
            
            const controlX1 = sourceX + (targetX - sourceX) * 0.5
            const controlX2 = sourceX + (targetX - sourceX) * 0.5
            
            return `M ${sourceX} ${sourceY} C ${controlX1} ${sourceY}, ${controlX2} ${targetY}, ${targetX} ${targetY}`
        })
        .attr('stroke', (d: FlowLink) => colorScale(d.source.id))
        .attr('stroke-width', (d: FlowLink) => linkWidthScale(Math.max(1, d.value)))
        .attr('fill', 'none')
        .attr('opacity', 0.5)
        .style('cursor', 'pointer')
        .on('mouseover', function(event, d: FlowLink) {
            d3.select(this)
                .attr('opacity', 0.8)
                .attr('stroke-width', linkWidthScale(Math.max(1, d.value)) * 1.5)
        })
        .on('mouseout', function(event, d: FlowLink) {
            d3.select(this)
                .attr('opacity', 0.5)
                .attr('stroke-width', linkWidthScale(Math.max(1, d.value)))
        })
    
    // Draw nodes
    const node = g.append('g')
        .selectAll('g')
        .data(nodes.value)
        .enter()
        .append('g')
        .style('cursor', 'pointer')
        .on('click', (event: MouseEvent, d: FlowNode) => {
            emit('nodeClick', d.id)
        })
    
    // Node rectangles
    node.append('rect')
        .attr('x', (d: FlowNode) => d.x)
        .attr('y', (d: FlowNode) => d.y)
        .attr('width', (d: FlowNode) => d.width)
        .attr('height', (d: FlowNode) => d.height)
        .attr('fill', (d: FlowNode) => colorScale(d.id))
        .attr('stroke', '#fff')
        .attr('stroke-width', 2)
        .on('mouseover', function() {
            d3.select(this).attr('opacity', 0.8)
        })
        .on('mouseout', function() {
            d3.select(this).attr('opacity', 1)
        })
    
    // Node labels (at bottom of rectangle)
    node.append('text')
        .attr('x', (d: FlowNode) => d.x + d.width / 2)
        .attr('y', (d: FlowNode) => d.y + d.height + labelOffset)
        .attr('text-anchor', 'middle')
        .attr('font-size', '11px')
        .attr('font-weight', '600')
        .attr('fill', '#333')
        .text((d: FlowNode) => d.name)
    
    // Node count badges (at top of rectangle)
    node.append('text')
        .attr('x', (d: FlowNode) => d.x + d.width / 2)
        .attr('y', (d: FlowNode) => d.y - 5)
        .attr('text-anchor', 'middle')
        .attr('font-size', '10px')
        .attr('font-weight', 'bold')
        .attr('fill', '#666')
        .text((d: FlowNode) => d.count > 0 ? `(${d.count})` : '')
}

let resizeObserver: ResizeObserver | null = null

onMounted(async () => {
    await nextTick()
    updateDimensions()
    renderSankey()
    
    if (containerRef.value) {
        resizeObserver = new ResizeObserver(() => {
            updateDimensions()
            renderSankey()
        })
        resizeObserver.observe(containerRef.value)
    }
    
    window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
    if (resizeObserver) {
        resizeObserver.disconnect()
    }
    window.removeEventListener('resize', handleResize)
})

function handleResize() {
    updateDimensions()
    renderSankey()
}

watch(() => props.models, async () => {
    await nextTick()
    updateDimensions()
    renderSankey()
}, { deep: true })
</script>

<style scoped>
.sankey-container {
    width: 100%;
    height: 100%;
    min-height: 400px;
}

svg {
    width: 100%;
    height: 100%;
}
</style>

