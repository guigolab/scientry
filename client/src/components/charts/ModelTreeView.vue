<template>
  <div class="model-tree-view">
    <svg ref="svgRef" class="tree-svg"></svg>
    <div ref="cardsContainer" class="cards-container">
      <router-link
        v-for="node in treeNodes"
        :key="node.data.name"
        :to="{ name: 'details', params: { modelName: node.data.name, projectId } }"
        class="tree-node-card"
        :class="{ 
          'active': isActive(node.data.name),
          'has-reference': node.data.reference_model 
        }"
        :style="{
          left: `${node.x}px`,
          top: `${node.y}px`
        }"
      >
        <Card class="model-card">
          <template #content>
            <div class="model-item-header">
              <i 
                :class="node.data.reference_model ? 'pi pi-link' : 'pi pi-box'" 
                :style="`font-size: 1.25rem; color: var(--p-${isActive(node.data.name) ? 'primary' : (node.data.reference_model ? 'info' : 'primary')}-color);`"
              ></i>
              <div class="model-info">
                <span class="model-name">{{ node.data.name }}</span>
                <span v-if="node.data.reference_model" class="reference-badge">
                  <i class="pi pi-arrow-left" style="font-size: 0.75rem;"></i>
                  {{ node.data.reference_model }}
                </span>
              </div>
            </div>
            
            <!-- Stats Row -->
            <div v-if="stats[node.data.name] && !stats[node.data.name].isLoading" class="model-stats-row">
              <div class="stat-item" v-if="stats[node.data.name].records > 0">
                <i class="pi pi-database" style="font-size: 0.75rem;"></i>
                <span>{{ stats[node.data.name].records }}</span>
              </div>
              <div class="stat-item" v-if="stats[node.data.name].protocols > 0">
                <i class="pi pi-file" style="font-size: 0.75rem;"></i>
                <span>{{ stats[node.data.name].protocols }}</span>
              </div>
              <div class="stat-item" v-if="stats[node.data.name].images > 0">
                <i class="pi pi-image" style="font-size: 0.75rem;"></i>
                <span>{{ stats[node.data.name].images }}</span>
              </div>
            </div>
            <div v-else-if="stats[node.data.name]?.isLoading" class="loading-stats">
              <ProgressSpinner size="small" />
            </div>
          </template>
        </Card>
      </router-link>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import ProgressSpinner from 'primevue/progressspinner'
import Card from 'primevue/card'
// Only import needed D3 modules to reduce bundle size by ~200 KB
import { hierarchy, tree } from 'd3-hierarchy'
import { select } from 'd3-selection'
import { linkHorizontal } from 'd3-shape'
import type { HierarchyPointNode, HierarchyNode } from 'd3-hierarchy'

interface Model {
  name: string
  reference_model?: string
}

interface TreeNode extends HierarchyPointNode<Model> {
  x: number
  y: number
}

const props = defineProps<{
  models: Model[]
  stats: Record<string, { records: number, protocols: number, images: number, isLoading: boolean }>
  projectId: string
}>()

const route = useRoute()
const svgRef = ref<SVGSVGElement | null>(null)
const cardsContainer = ref<HTMLDivElement | null>(null)
const treeNodes = ref<TreeNode[]>([])

const cardWidth = 280
const cardHeight = 120
const horizontalSpacing = 120
const verticalSpacing = 60

function isActive(modelName: string) {
  return route.params.modelName === modelName
}

function buildHierarchy(models: Model[]): HierarchyNode<Model> {
  const modelMap = new Map<string, Model & { children?: Model[] }>()
  
  models.forEach(model => {
    modelMap.set(model.name, { ...model, children: [] })
  })
  
  const roots: (Model & { children?: Model[] })[] = []
  
  models.forEach(model => {
    const node = modelMap.get(model.name)!
    
    if (model.reference_model) {
      const parent = modelMap.get(model.reference_model)
      if (parent) {
        parent.children = parent.children || []
        parent.children.push(node)
      } else {
        roots.push(node)
      }
    } else {
      roots.push(node)
    }
  })
  
  if (roots.length > 1) {
    return hierarchy({
      name: '__root__',
      children: roots
    } as any)
  } else if (roots.length === 1) {
    return hierarchy(roots[0])
  } else {
    return hierarchy(models[0] ? { ...models[0], children: [] } : { name: 'Empty' } as any)
  }
}

function updateTree() {
  if (!svgRef.value || !cardsContainer.value || props.models.length === 0) return
  
  // Build hierarchy
  const root = buildHierarchy(props.models)
  
  // Create horizontal tree layout
  const treeLayout = tree<Model>()
    .nodeSize([cardHeight + verticalSpacing, cardWidth + horizontalSpacing])
    .separation((a, b) => a.parent === b.parent ? 1 : 1.5)
  
  // Generate tree
  const treeData = treeLayout(root)
  
  // Get all nodes (excluding virtual root if present)
  const rawNodes = treeData.descendants().filter(d => d.data.name !== '__root__')
  
  // Calculate bounds before swapping to get correct dimensions
  let minX = Infinity, maxX = -Infinity
  let minY = Infinity, maxY = -Infinity
  
  rawNodes.forEach(node => {
    minX = Math.min(minX, node.x)
    maxX = Math.max(maxX, node.x)
    minY = Math.min(minY, node.y)
    maxY = Math.max(maxY, node.y)
  })
  
  // Add padding
  const padding = 40
  // For horizontal layout: depth (y) becomes width, spread (x) becomes height
  const width = maxY - minY + cardWidth + padding * 2
  const height = maxX - minX + cardHeight + padding * 2
  
  // Now swap x/y for horizontal layout and adjust positions
  const nodes = rawNodes.map(node => ({
    ...node,
    x: node.y - minY + padding,  // Horizontal position (depth)
    y: node.x - minX + padding   // Vertical position (spread)
  })) as TreeNode[]
  
  const links = treeData.links().filter(l => 
    l.source.data.name !== '__root__' && l.target.data.name !== '__root__'
  )
  
  // Update SVG size
  const svg = select(svgRef.value)
  svg.attr('width', width)
    .attr('height', height)
  
  // Update container size
  cardsContainer.value.style.width = `${width}px`
  cardsContainer.value.style.height = `${height}px`
  
  // Clear previous paths
  svg.selectAll('*').remove()
  
  // Create horizontal link generator
  const linkGenerator = linkHorizontal<any, any>()
    .x((d: any) => d.x)
    .y((d: any) => d.y)
  
  // Draw links connecting cards horizontally
  svg.selectAll('.link')
    .data(links)
    .enter()
    .append('path')
    .attr('class', 'link')
    .attr('d', d => {
      // Source: right edge, middle of card
      const sourceNode = nodes.find(n => n.data.name === (d.source as any).data.name)!
      const targetNode = nodes.find(n => n.data.name === (d.target as any).data.name)!
      
      const sourceX = sourceNode.x + cardWidth
      const sourceY = sourceNode.y + cardHeight / 2
      const targetX = targetNode.x
      const targetY = targetNode.y + cardHeight / 2
      
      return linkGenerator({ 
        source: { x: sourceX, y: sourceY }, 
        target: { x: targetX, y: targetY } 
      })
    })
    .attr('fill', 'none')
    .attr('stroke', 'var(--va-info)')
    .attr('stroke-width', 2)
    .attr('opacity', 0.6)
  
  // Update nodes for cards
  treeNodes.value = nodes
}

watch(() => props.models, () => {
  nextTick(() => {
    updateTree()
  })
}, { deep: true, immediate: true })

onMounted(() => {
  nextTick(() => {
    updateTree()
  })
})
</script>

<style scoped>
.model-tree-view {
  width: 100%;
  height: 100%;
  min-height: 400px;
  max-height: 600px;
  position: relative;
  overflow: auto;
  background: linear-gradient(135deg, rgba(var(--va-background-element-rgb), 0.5) 0%, rgba(var(--va-background-secondary-rgb), 0.5) 100%);
  border-radius: 12px;
  padding: 2rem;
  box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.05);
  display: flex;
  align-items: center;
  justify-content: center;
}

.tree-svg {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 1;
}

.cards-container {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 2;
  min-height: 400px;
}

.tree-node-card {
  position: absolute;
  width: 280px;
  text-decoration: none;
  transition: all 0.3s ease;
  transform-origin: center;
}

.model-card {
  transition: all 0.3s ease;
  border-radius: 10px;
  border: 2px solid transparent;
  box-shadow: var(--shadow-md);
}

.tree-node-card:hover .model-card {
  transform: scale(1.05);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
  border-color: var(--va-primary);
  z-index: 10;
}

.tree-node-card.active .model-card {
  background: linear-gradient(135deg, var(--va-primary) 0%, var(--va-secondary) 100%);
  box-shadow: 0 8px 24px rgba(var(--va-primary-rgb), 0.35);
  transform: scale(1.05);
  border-color: var(--va-primary);
  z-index: 10;
}

.tree-node-card.active .model-name,
.tree-node-card.active .reference-badge,
.tree-node-card.active .stat-item,
.tree-node-card.active .va-icon {
  color: white !important;
}

/* Model Item Header */
.model-item-header {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.model-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}

.model-name {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--va-textPrimary);
  text-transform: capitalize;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reference-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  color: var(--va-info);
  font-weight: 500;
}

/* Model Stats Row */
.model-stats-row {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding-top: 0.5rem;
  border-top: 1px solid rgba(var(--va-background-border-rgb), 0.3);
}

.tree-node-card.active .model-stats-row {
  border-top-color: rgba(255, 255, 255, 0.3);
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.8125rem;
  color: var(--va-textSecondary);
  font-weight: 500;
}

.stat-item span {
  font-weight: 600;
}

.loading-stats {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem 0;
}

/* Scrollbar styling */
.model-tree-view::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.model-tree-view::-webkit-scrollbar-track {
  background: var(--va-backgroundElement);
  border-radius: 4px;
}

.model-tree-view::-webkit-scrollbar-thumb {
  background: var(--va-backgroundBorder);
  border-radius: 4px;
}

.model-tree-view::-webkit-scrollbar-thumb:hover {
  background: var(--va-neutral);
}

/* Responsive */
@media (max-width: 1024px) {
  .model-tree-view {
    max-height: 550px;
    padding: 1.5rem;
  }
}

@media (max-width: 768px) {
  .model-tree-view {
    max-height: 500px;
    padding: 1rem;
  }

  .tree-node-card {
    width: 240px;
    transform: scale(0.95);
  }

  .model-name {
    font-size: 0.875rem;
  }

  .stat-item {
    font-size: 0.75rem;
  }

  .model-item-header {
    gap: 0.625rem;
  }
}

@media (max-width: 480px) {
  .model-tree-view {
    max-height: 400px;
    padding: 0.75rem;
  }

  .tree-node-card {
    width: 200px;
    transform: scale(0.9);
  }

  .model-stats-row {
    gap: 0.5rem;
  }

  .stat-item {
    font-size: 0.6875rem;
    gap: 0.25rem;
  }

  .model-item-header {
    gap: 0.5rem;
  }

  .model-name {
    font-size: 0.8125rem;
  }
}
</style>
