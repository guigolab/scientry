<template>
    <div class="relationship-graph" ref="containerElement">
        <svg :width="width" :height="height" ref="svgElement" :viewBox="`0 0 ${width} ${height}`" preserveAspectRatio="xMidYMid meet">
            <defs>
                <marker id="arrowhead" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto">
                    <polygon points="0 0, 10 3, 0 6" fill="#2c82e0" />
                </marker>
                <filter id="glow">
                    <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
                    <feMerge>
                        <feMergeNode in="coloredBlur"/>
                        <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                </filter>
            </defs>
            
            <!-- Connection lines with curves -->
            <g class="links">
                <path
                    v-for="(link, index) in links"
                    :key="`link-${index}`"
                    :d="createPath(link)"
                    stroke="#2c82e0"
                    stroke-width="2"
                    fill="none"
                    marker-end="url(#arrowhead)"
                    class="relationship-line"
                />
            </g>
            
            <!-- Model nodes -->
            <g class="nodes">
                <g
                    v-for="node in nodes"
                    :key="node.id"
                    :transform="`translate(${node.x}, ${node.y})`"
                    class="node-group"
                >
                    <!-- Node circle with glow effect -->
                    <circle
                        :r="getNodeRadius(node)"
                        :fill="node.isRoot ? '#2c82e0' : '#06d6a0'"
                        class="node-circle"
                        :class="{ 'root-node': node.isRoot }"
                    />
                    
                    <!-- Record count badge -->
                    <g v-if="node.count > 0">
                        <circle
                            :cx="getBadgeX(node)"
                            :cy="getBadgeY(node)"
                            :r="getBadgeRadius()"
                            fill="#ef476f"
                            class="count-badge"
                        />
                        <text
                            :x="getBadgeX(node)"
                            :y="getBadgeY(node) + 4"
                            text-anchor="middle"
                            fill="white"
                            :font-size="getBadgeFontSize()"
                            font-weight="bold"
                        >
                            {{ formatCount(node.count) }}
                        </text>
                    </g>
                    
                    <!-- Model name -->
                    <text
                        text-anchor="middle"
                        fill="white"
                        :font-size="getNodeFontSize(node)"
                        font-weight="600"
                        dy="5"
                    >
                        <tspan
                            v-for="(line, idx) in wrapText(node.name, node.isRoot ? 12 : 10)"
                            :key="idx"
                            x="0"
                            :dy="idx === 0 ? 0 : '1.2em'"
                        >
                            {{ line }}
                        </tspan>
                    </text>
                </g>
            </g>
        </svg>
        
        <!-- Legend -->
        <div class="legend">
            <div class="legend-item">
                <div class="legend-color root-color"></div>
                <span>Root Model</span>
            </div>
            <div class="legend-item">
                <div class="legend-color child-color"></div>
                <span>Referenced Model</span>
            </div>
            <div class="legend-item">
                <div class="legend-color count-color"></div>
                <span>Record Count</span>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch, nextTick } from 'vue';

interface ModelNode {
    id: string;
    name: string;
    refModel?: string;
    count: number;
    x: number;
    y: number;
    isRoot: boolean;
    level: number;
}

interface Link {
    source: ModelNode;
    target: ModelNode;
}

const props = defineProps<{
    models: Array<{ name: string; refModel: string | undefined; counts: number }>;
}>();

const width = ref(800);
const height = ref(500);
const svgElement = ref<SVGSVGElement | null>(null);
const containerElement = ref<HTMLDivElement | null>(null);
const isMobile = ref(false);

const nodes = computed<ModelNode[]>(() => {
    const modelMap = new Map<string, ModelNode>();
    
    // First pass: create all nodes
    props.models.forEach((model: { name: string; refModel: string | undefined; counts: number }) => {
        modelMap.set(model.name, {
            id: model.name,
            name: model.name,
            refModel: model.refModel,
            count: model.counts,
            x: 0,
            y: 0,
            isRoot: !model.refModel,
            level: 0
        });
    });
    
    return Array.from(modelMap.values());
});

const links = computed<Link[]>(() => {
    const linkArray: Link[] = [];
    
    nodes.value.forEach((node: ModelNode) => {
        if (node.refModel) {
            const targetNode = nodes.value.find((n: ModelNode) => n.id === node.refModel);
            if (targetNode) {
                linkArray.push({
                    source: targetNode,
                    target: node
                });
            }
        }
    });
    
    return linkArray;
});

function calculateLayout() {
    if (nodes.value.length === 0) return;
    
    // Group models by hierarchy level
    const levels: ModelNode[][] = [];
    const processed = new Set<string>();
    const nodeMap = new Map<string, ModelNode>(nodes.value.map((n: ModelNode) => [n.id, n]));
    
    // Find root nodes (no reference)
    const rootNodes = nodes.value.filter((n: ModelNode) => n.isRoot);
    if (rootNodes.length === 0) {
        // Handle case where all nodes have references (circular or orphaned)
        levels.push([...nodes.value]);
    } else {
        levels.push(rootNodes);
        rootNodes.forEach((n: ModelNode) => {
            n.level = 0;
            processed.add(n.id);
        });
        
        // Build hierarchy levels - handle multiple children per parent
        let currentLevel = 0;
        let maxLevels = 10;
        
        while (processed.size < nodes.value.length && currentLevel < maxLevels) {
            const nextLevel: ModelNode[] = [];
            
            // Find all nodes whose parent is in the current level
            nodes.value.forEach((node: ModelNode) => {
                if (!processed.has(node.id) && node.refModel) {
                    const parent: ModelNode | undefined = nodeMap.get(node.refModel);
                    if (parent && processed.has(parent.id) && parent.level === currentLevel) {
                        nextLevel.push(node);
                        node.level = currentLevel + 1;
                        processed.add(node.id);
                    }
                }
            });
            
            if (nextLevel.length > 0) {
                levels.push(nextLevel);
            }
            currentLevel++;
        }
        
        // Handle any remaining unprocessed nodes (orphaned references)
        const unprocessed = nodes.value.filter((n: ModelNode) => !processed.has(n.id));
        if (unprocessed.length > 0) {
            unprocessed.forEach((n: ModelNode) => n.level = levels.length);
            levels.push(unprocessed);
        }
    }
    
    // Calculate responsive dimensions
    const minPadding = isMobile.value ? 40 : 80;
    const maxPadding = isMobile.value ? 60 : 120;
    const padding = Math.min(maxPadding, Math.max(minPadding, width.value * 0.1));
    
    // Calculate vertical spacing based on number of levels
    const availableHeight = height.value - 2 * padding;
    const levelHeight = levels.length > 1 ? availableHeight / (levels.length - 1) : 0;
    
    // Position nodes based on levels
    levels.forEach((level, levelIndex) => {
        const availableWidth = width.value - 2 * padding;
        
        // Calculate horizontal spacing
        let nodeSpacing: number;
        let startX: number;
        
        if (level.length === 1) {
            startX = width.value / 2;
            nodeSpacing = 0;
        } else {
            // Distribute nodes evenly across the available width
            const minNodeSpacing = isMobile.value ? 80 : 120;
            const idealSpacing = availableWidth / (level.length - 1);
            
            if (idealSpacing < minNodeSpacing && level.length > 2) {
                // If nodes are too close, use minimum spacing and allow overflow
                nodeSpacing = minNodeSpacing;
                const totalWidth = nodeSpacing * (level.length - 1);
                startX = (width.value - totalWidth) / 2;
            } else {
                nodeSpacing = idealSpacing;
                startX = padding;
            }
        }
        
        // Position each node in the level
        level.forEach((node, nodeIndex) => {
            node.y = padding + levelIndex * levelHeight;
            node.x = level.length === 1 ? startX : startX + nodeIndex * nodeSpacing;
        });
    });
}

function createPath(link: Link): string {
    const dx = link.target.x - link.source.x;
    const dy = link.target.y - link.source.y;
    
    // Calculate the angle to adjust the arrow end point
    const angle = Math.atan2(dy, dx);
    const targetRadius = getNodeRadius(link.target);
    
    // Adjust target point to stop at the edge of the target node
    const targetX = link.target.x - Math.cos(angle) * (targetRadius + 5);
    const targetY = link.target.y - Math.sin(angle) * (targetRadius + 5);
    
    // Create a curved path using quadratic bezier
    const controlPointY = link.source.y + (link.target.y - link.source.y) / 2;
    
    return `M ${link.source.x} ${link.source.y} Q ${link.source.x} ${controlPointY}, ${targetX} ${targetY}`;
}

function getNodeRadius(node: ModelNode): number {
    if (isMobile.value) {
        return node.isRoot ? 35 : 28;
    }
    return node.isRoot ? 45 : 35;
}

function getNodeFontSize(node: ModelNode): number {
    if (isMobile.value) {
        return node.isRoot ? 11 : 10;
    }
    return node.isRoot ? 13 : 11;
}

function getBadgeRadius(): number {
    return isMobile.value ? 14 : 18;
}

function getBadgeX(node: ModelNode): number {
    const radius = getNodeRadius(node);
    return radius * 0.6;
}

function getBadgeY(node: ModelNode): number {
    const radius = getNodeRadius(node);
    return -radius * 0.6;
}

function getBadgeFontSize(): number {
    return isMobile.value ? 10 : 12;
}

function formatCount(count: number): string {
    if (count >= 1000000) {
        return (count / 1000000).toFixed(1) + 'M';
    }
    if (count >= 1000) {
        return (count / 1000).toFixed(1) + 'k';
    }
    return count.toString();
}

function wrapText(text: string, maxLength: number): string[] {
    if (text.length <= maxLength) return [text];
    
    // Try to split at space or underscore
    const words = text.split(/[\s_-]/);
    if (words.length > 1 && words[0].length <= maxLength) {
        return [words[0], words.slice(1).join(' ').substring(0, maxLength)];
    }
    
    // Otherwise truncate
    return [text.substring(0, maxLength - 2) + '..'];
}

function updateDimensions() {
    if (containerElement.value) {
        const containerWidth = containerElement.value.clientWidth;
        const containerHeight = containerElement.value.clientHeight;
        
        // Update mobile state
        isMobile.value = containerWidth < 768;
        
        // Set responsive dimensions
        width.value = Math.max(300, containerWidth);
        
        // Adjust height based on number of models and screen size
        const minHeight = isMobile.value ? 300 : 400;
        const maxHeight = isMobile.value ? 500 : 700;
        const modelsCount = nodes.value.length;
        const calculatedHeight = Math.min(maxHeight, Math.max(minHeight, modelsCount * 80));
        
        height.value = containerHeight > 0 ? Math.min(maxHeight, containerHeight) : calculatedHeight;
    }
}

let resizeObserver: ResizeObserver | null = null;

onMounted(async () => {
    await nextTick();
    updateDimensions();
    calculateLayout();
    
    // Use ResizeObserver for better responsiveness
    if (containerElement.value) {
        resizeObserver = new ResizeObserver(() => {
            updateDimensions();
            calculateLayout();
        });
        resizeObserver.observe(containerElement.value);
    }
    
    // Fallback to window resize listener
    window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
    if (resizeObserver) {
        resizeObserver.disconnect();
    }
    window.removeEventListener('resize', handleResize);
});

function handleResize() {
    updateDimensions();
    calculateLayout();
}

watch(() => props.models, async () => {
    await nextTick();
    updateDimensions();
    calculateLayout();
}, { deep: true });
</script>

<style scoped>
.relationship-graph {
    width: 100%;
    height: 100%;
    min-height: 400px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
}

svg {
    width: 100%;
    height: auto;
    max-width: 100%;
    border-radius: 12px;
    background: linear-gradient(135deg, #f5f7fa 0%, #e8ecf1 100%);
    box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.05);
}

.node-circle {
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.15));
    cursor: pointer;
}

.node-circle:hover {
    filter: drop-shadow(0 6px 16px rgba(0, 0, 0, 0.3));
}

.root-node {
    filter: drop-shadow(0 4px 12px rgba(44, 130, 224, 0.4));
}

.root-node:hover {
    filter: drop-shadow(0 6px 20px rgba(44, 130, 224, 0.6));
}

.count-badge {
    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
    transition: all 0.3s ease;
}

.relationship-line {
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    opacity: 0.7;
}

.relationship-line:hover {
    stroke-width: 3;
    stroke: #ef476f;
    opacity: 1;
}

.node-group {
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.node-group:hover {
    filter: brightness(1.1);
}

.legend {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1rem;
    padding: 0.75rem 1.5rem;
    background: white;
    border-radius: 8px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    width: fit-content;
    max-width: 100%;
}

.legend-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.875rem;
    white-space: nowrap;
}

.legend-color {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
    flex-shrink: 0;
}

.root-color {
    background: #2c82e0;
}

.child-color {
    background: #06d6a0;
}

.count-color {
    background: #ef476f;
}

/* Mobile responsive styles */
@media (max-width: 768px) {
    .relationship-graph {
        min-height: 300px;
        gap: 0.75rem;
    }
    
    .legend {
        gap: 0.75rem;
        padding: 0.5rem 1rem;
        font-size: 0.75rem;
    }
    
    .legend-item {
        font-size: 0.75rem;
        gap: 0.375rem;
    }
    
    .legend-color {
        width: 14px;
        height: 14px;
    }
}

@media (max-width: 480px) {
    .relationship-graph {
        min-height: 250px;
    }
    
    .legend {
        gap: 0.5rem;
        padding: 0.5rem 0.75rem;
    }
}

/* Ensure SVG text is selectable on touch devices */
@media (hover: none) {
    .node-circle {
        cursor: default;
    }
}
</style>

