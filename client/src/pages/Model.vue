<template>
    <div class="space-y-6">
        <!-- Main Content Grid -->
        <div class="grid gap-6 lg:grid-cols-[1fr_2fr]">
            <!-- Left Column: Attributes & Relationships -->
            <div class="min-w-0 flex flex-col gap-6">
                <!-- Attributes Card -->
                <div class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div class="flex items-center gap-3 border-b border-slate-200 px-6 py-4">
                        <i class="pi pi-list text-2xl text-primary-500"></i>
                        <h2 class="text-xl font-semibold text-slate-900">Attributes</h2>
                    </div>
                    <div class="px-6 py-6">
                        <div v-if="fields.length === 0" class="flex flex-col items-center gap-2 py-8 text-center text-slate-500">
                            <i class="pi pi-inbox text-3xl"></i>
                            <p class="text-sm">No attributes defined</p>
                        </div>
                        <div v-else class="space-y-3">
                            <div 
                                v-for="field in displayedFields" 
                                :key="field.key" 
                                class="attribute-item"
                            >
                                <div 
                                    class="flex items-center justify-between p-4 rounded-lg border border-slate-200 hover:border-primary-400 hover:shadow-md transition-all cursor-pointer bg-slate-50/80"
                                    @click="fieldOverlays[field.key]?.toggle($event)"
                                >
                                    <div class="flex items-center gap-3 flex-1">
                                        <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-100">
                                            <i :class="getIconForField(field.type)" class="text-primary-600"></i>
                                        </div>
                                        <div class="flex-1">
                                            <div class="flex items-center gap-2">
                                                <h3 class="font-semibold text-slate-900">{{ field.key }}</h3>
                                                <Badge v-if="idFormat.includes(field.key)" severity="warning" value="ID" size="small" />
                                                <Badge v-else-if="field.required" severity="danger" value="Req" size="small" />
                                            </div>
                                            <p class="text-xs text-slate-500 mt-1">{{ field.type }}</p>
                                        </div>
                                    </div>
                                    <i class="pi pi-chevron-right text-slate-400"></i>
                                </div>
                                <OverlayPanel 
                                    :ref="el => { if (el) fieldOverlays[field.key] = el }"
                                    :dismissable="true"
                                    class="attribute-dropdown-content"
                                >
                                    <div class="field-details">
                                        <div class="detail-row">
                                            <i :class="getIconForField(field.type)" :style="`font-size: 0.875rem; color: var(--p-${getTypeColor(field.type)}-color);`"></i>
                                            <span class="detail-label">Type:</span>
                                            <Chip size="small" :severity="getTypeColor(field.type)" outlined>
                                                {{ field.type }}
                                            </Chip>
                                        </div>

                                        <div class="detail-row description">
                                            <i class="pi pi-align-left" style="font-size: 0.875rem; color: var(--p-text-muted-color);"></i>
                                            <span class="detail-text">
                                                {{ field.description || 'No description available' }}
                                            </span>
                                        </div>

                                        <div v-if="field.multi" class="detail-row">
                                            <i class="pi pi-th-large" style="font-size: 0.875rem; color: var(--p-info-color);"></i>
                                            <span class="detail-label">Multiple Choice:</span>
                                            <Chip size="small" severity="info">Yes</Chip>
                                        </div>

                                        <div v-if="field.choices?.length" class="detail-row choices">
                                            <i class="pi pi-tags" style="font-size: 0.875rem; color: var(--p-success-color);"></i>
                                            <div class="choices-content">
                                                <span class="detail-label">Choices:</span>
                                                <div class="choices-list">
                                                    <Chip v-for="choice in field.choices" :key="choice"
                                                        size="small" severity="success" outlined>
                                                        {{ choice }}
                                                    </Chip>
                                                </div>
                                            </div>
                                        </div>

                                        <div v-if="field.regex" class="detail-row">
                                            <i class="pi pi-code" style="font-size: 0.875rem; color: var(--p-warning-color);"></i>
                                            <span class="detail-label">Regex:</span>
                                            <code class="regex-code">{{ field.regex }}</code>
                                        </div>
                                    </div>
                                </OverlayPanel>
                            </div>
                            <Button 
                                v-if="fields.length > 10 && !showAllAttributes"
                                @click="showAllAttributes = true" 
                                size="small" 
                                severity="primary"
                                outlined 
                                class="w-full mt-2"
                            >
                                <i class="pi pi-plus mr-1"></i>
                                Show {{ fields.length - 10 }} more
                            </Button>
                            <Button 
                                v-if="fields.length > 10 && showAllAttributes"
                                @click="showAllAttributes = false" 
                                size="small" 
                                severity="primary"
                                outlined 
                                class="w-full mt-2"
                            >
                                <i class="pi pi-minus mr-1"></i>
                                Show less
                            </Button>
                        </div>
                    </div>
                </div>

                <!-- Reference Model Card -->
                <div v-if="refModel" class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div class="flex items-center gap-3 border-b border-slate-200 px-6 py-4">
                        <i class="pi pi-link text-2xl text-primary-500"></i>
                        <h2 class="text-xl font-semibold text-slate-900">Reference Model</h2>
                    </div>
                    <div class="px-6 py-6">
                        <Button 
                            :to="{ name: 'details', params: { projectId, modelName: refModel.name } }"
                            severity="info" 
                            outlined
                            class="w-full group"
                        >
                            <i class="pi pi-cube mr-2"></i>
                            {{ refModel.name }}
                            <i class="pi pi-arrow-right ml-2 group-hover:translate-x-1 transition-transform"></i>
                        </Button>
                    </div>
                </div>

                <!-- Child Models Card -->
                <div v-if="relatedModels && relatedModels.length" class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div class="flex items-center gap-3 border-b border-slate-200 px-6 py-4">
                        <i class="pi pi-git-branch text-2xl text-primary-500"></i>
                        <h2 class="text-xl font-semibold text-slate-900">Child Models</h2>
                    </div>
                    <div class="px-6 py-6">
                        <div class="space-y-2">
                            <Button 
                                v-for="m in relatedModels" 
                                :key="m.name"
                                :to="{ name: 'details', params: { projectId, modelName: m.name } }"
                                severity="success" 
                                outlined
                                class="w-full group"
                            >
                                <i class="pi pi-cube mr-2"></i>
                                {{ m.name }}
                                <i class="pi pi-arrow-right ml-2 group-hover:translate-x-1 transition-transform"></i>
                            </Button>
                        </div>
                    </div>
                </div>

                <!-- Empty Relationships State -->
                <div v-if="!refModel && (!relatedModels || !relatedModels.length)" class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div class="px-6 py-6">
                        <div class="flex flex-col items-center gap-2 py-8 text-center text-slate-500">
                            <div class="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100">
                                <i class="pi pi-sitemap text-2xl text-slate-400"></i>
                            </div>
                            <h4 class="text-lg font-semibold text-slate-900">No Relationships</h4>
                            <p class="text-sm text-slate-600">
                                This model is standalone with no parent or child models
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Right Column: Charts & Data Visualization -->
            <div class="min-w-0 flex flex-col gap-6">
                <!-- Data Distribution Chart -->
                <div v-if="totalRecords > 0 && visualizableFields.length > 0" class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div class="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                        <div class="flex items-center gap-3">
                            <i class="pi pi-chart-bar text-2xl text-primary-500"></i>
                            <h2 class="text-xl font-semibold text-slate-900">Data Distribution</h2>
                        </div>
                        <Button 
                            v-if="selectedFieldChart" 
                            severity="primary" 
                            outlined
                            icon="pi pi-download" 
                            @click="downloadChart" 
                            size="small"
                            label="Download"
                        />
                    </div>
                    <div class="px-6 py-6">
                        <div class="mb-4">
                            <Dropdown 
                                v-model="selectedField" 
                                :options="visualizableFields"
                                placeholder="Select field to visualize" 
                                class="w-full" 
                                optionLabel="label"
                                optionValue="key"
                            >
                                <template #value="slotProps">
                                    <div v-if="slotProps.value" class="flex align-items-center">
                                        <i class="pi pi-filter mr-2"></i>
                                        <span>{{ visualizableFields.find(f => f.key === slotProps.value)?.label }}</span>
                                    </div>
                                    <span v-else>{{ slotProps.placeholder }}</span>
                                </template>
                            </Dropdown>
                        </div>
                        <div class="chart-content" v-if="selectedFieldChart">
                            <component :is="selectedFieldChartComponent" :chart-id="selectedFieldChart.chartId"
                                :chart-options="selectedFieldChart.chartOptions"
                                :chart-data="selectedFieldChart.data" />
                        </div>
                        <div v-else class="flex flex-col items-center justify-center py-12 text-center text-slate-500">
                            <i class="pi pi-hand-pointer text-4xl mb-3 text-primary-500"></i>
                            <p class="text-sm">
                                Select a field above to visualize data distribution
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Empty Chart State -->
                <div v-if="totalRecords === 0" class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div class="px-6 py-6">
                        <div class="flex flex-col items-center gap-4 py-12 text-center">
                            <div class="flex h-20 w-20 items-center justify-center rounded-full bg-slate-100">
                                <i class="pi pi-chart-line text-4xl text-slate-400"></i>
                            </div>
                            <h3 class="text-lg font-semibold text-slate-900">No Activity Data</h3>
                            <p class="text-slate-600 max-w-md">
                                Start adding records to see creation trends and analytics over time
                            </p>
                            <Button severity="primary" icon="pi pi-plus" @click="navigateToRecords" label="Add First Record" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>
<script setup lang="ts">
import { computed, onMounted, watch, ref } from 'vue';
import { useRecordStore } from '../stores/record-store';
import { useDateChart, chartTypesMap, getChartOptions, processChartData } from '../composables/chartConfigs';
import { useRouter } from 'vue-router';
import { ChartTypes, ResearchFilter } from '../data/types';
import { useProjectStore } from '../stores/project-store';
import { useModelStore } from '../stores/model-store';
import { useGlobalStore } from '../stores/global-store';
import Button from 'primevue/button';
import Chip from 'primevue/chip';
import Badge from 'primevue/badge';
import OverlayPanel from 'primevue/overlaypanel';
import Dropdown from 'primevue/dropdown';

const props = defineProps<{
    projectId: string,
    modelName: string,
}>()

const router = useRouter()
const recordStore = useRecordStore()
const projectStore = useProjectStore()
const modelStore = useModelStore()
const globalStore = useGlobalStore()

const models = computed(() => projectStore.schema?.models)
const relatedModels = computed(() => models.value?.filter((model: { reference_model?: string }) => model.reference_model === props.modelName))
const refModel = computed(() => modelStore.refModel)
const query = computed(() => ({ project_id: props.projectId, model_name: props.modelName }))
const totalRecords = computed(() => modelStore.records)
const fields = computed(() => modelStore.filters)
const idFormat = computed(() => modelStore.idFormat)

// Selected field for interactive chart
const selectedField = ref<string | null>(null)
const showAllAttributes = ref(false)
const fieldOverlays = ref<Record<string, any>>({})

const displayedFields = computed(() => {
    if (showAllAttributes.value || fields.value.length <= 10) {
        return fields.value
    }
    return fields.value.slice(0, 10)
})

// Get fields that can be visualized (select and date types)
const visualizableFields = computed(() => {
    return fields.value
        .filter((field: ResearchFilter) => field.type === 'select' || field.type === 'date')
        .map((field: ResearchFilter) => ({
            key: field.key,
            label: field.key,
            type: field.type
        }))
})

// Field-based chart data
const fieldStats = computed(() => globalStore.recordStats)

const selectedFieldChart = computed(() => {
    if (!selectedField.value || !fieldStats.value.length) return null

    const fieldData = Object.fromEntries(fieldStats.value)
    const selectedFieldData = fields.value.find((f: ResearchFilter) => f.key === selectedField.value)

    if (!selectedFieldData) return null

    const chartType: ChartTypes = selectedFieldData.type === 'date' ? 'line' : 'doughnut'

    if (selectedFieldData.type === 'date') {
        const { labels, datasets, options } = useDateChart(fieldData, selectedField.value, '#2c82e0')
        return {
            chartId: `field_${selectedField.value}`,
            label: selectedField.value,
            type: chartType,
            data: { datasets, labels },
            chartOptions: options as any,
            description: `Distribution by ${selectedField.value}`
        }
    } else {
        const data = processChartData(fieldData, selectedField.value)
        const chartOptions = getChartOptions(chartType)
        return {
            chartId: `field_${selectedField.value}`,
            label: selectedField.value,
            type: chartType,
            data,
            chartOptions: chartOptions as any,
            description: `Distribution by ${selectedField.value}`
        }
    }
})

const selectedFieldChartComponent = computed(() => {
    if (!selectedFieldChart.value) return null
    const chartType = selectedFieldChart.value.type as ChartTypes
    return chartTypesMap[chartType]
})

onMounted(async () => {
    // Auto-select first visualizable field if available
    if (visualizableFields.value.length > 0) {
        selectedField.value = visualizableFields.value[0].key
    }
})

watch(() => props.modelName, async () => {
    await recordStore.getRecordStats('created', query.value)
    selectedField.value = null
    showAllAttributes.value = false

    // Auto-select first field when model changes
    if (visualizableFields.value.length > 0) {
        selectedField.value = visualizableFields.value[0].key
    }
}, { immediate: true })

watch(() => selectedField.value, async (newField: string | null) => {
    if (newField) {
        await globalStore.getRecordStats(newField, query.value)
    }
})

function navigateToRecords() {
    router.push({
        name: 'records',
        params: {
            projectId: props.projectId,
            modelName: props.modelName
        }
    })
}

function downloadChart() {
    if (!selectedFieldChart.value) return

    const canvas = document.getElementById(selectedFieldChart.value.chartId) as HTMLCanvasElement
    if (!canvas) {
        console.error('Canvas element not found')
        return
    }

    const dataURL = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.href = dataURL
    link.download = `${selectedFieldChart.value.chartId}.png`
    link.click()
}

function getIconForField(type: 'select' | 'date' | 'number' | 'text'): string {
    return type === 'select' ? 'pi-list' : type === 'date' ? 'pi-calendar' : type === 'number' ? 'pi-hashtag' : 'pi-align-left'
}

function getFieldColor(field: any): string {
    if (idFormat.value.includes(field.key)) return 'warning'
    if (field.required) return 'primary'
    return 'backgroundElement'
}

function getTypeColor(type: 'select' | 'date' | 'number' | 'text'): string {
    const colors = {
        select: 'success',
        date: 'info',
        number: 'warning',
        text: 'primary'
    }
    return colors[type] || 'primary'
}
</script>

<style scoped>
.attribute-item {
    transition: all 0.2s ease;
}

.attribute-dropdown-content {
    min-width: 320px;
    max-width: 400px;
    padding: 1rem;
    z-index: 1001;
}

.field-details {
    display: flex;
    flex-direction: column;
    gap: 1rem;
}

.detail-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem;
    background: rgba(var(--p-surface-100-rgb), 0.5);
    border-radius: 8px;
}

.detail-row.description {
    flex-direction: column;
    align-items: flex-start;
}

.detail-row.choices {
    flex-direction: column;
    align-items: flex-start;
}

.detail-label {
    font-weight: 600;
    font-size: 0.875rem;
    color: var(--p-text-color);
}

.detail-text {
    font-size: 0.875rem;
    color: var(--p-text-muted-color);
    line-height: 1.5;
}

.choices-content {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    width: 100%;
}

.choices-list {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
}

.regex-code {
    padding: 0.25rem 0.5rem;
    background: rgba(var(--p-warning-rgb), 0.1);
    border-radius: 4px;
    font-family: 'Courier New', monospace;
    font-size: 0.8125rem;
    color: var(--p-warning-color);
    flex: 1;
    overflow-x: auto;
}

.chart-content {
    min-height: 400px;
    padding: 1.5rem;
}

@media (max-width: 768px) {
    .attribute-dropdown-content {
        min-width: 100%;
        max-width: 100vw;
        padding: 0.75rem;
    }

    .chart-content {
        padding: 1rem;
        min-height: 350px;
    }
}
</style>
