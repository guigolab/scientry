<template>
    <Dialog 
        v-model:visible="recordStore.showChartModal" 
        :modal="true"
        :closable="true"
        :dismissableMask="true"
        :style="{ width: '70rem' }"
        :breakpoints="{ '960px': '90vw', '640px': '95vw' }"
    >
        <template #header>
            <div class="modal-header-content">
                <div class="header-icon">
                    <i class="pi pi-chart-bar" style="font-size: 1.5rem;"></i>
                </div>
                <div class="header-text">
                    <h3 class="va-h3 mb-1">Create Chart</h3>
                    <p class="va-text-secondary mb-0">Visualize your data with custom charts</p>
                </div>
            </div>
        </template>
        
        <!-- Chart Configuration Card -->
        <Card class="config-card">
            <template #content>
                <div class="config-header">
                    <i class="pi pi-sliders-h" style="font-size: 0.875rem; color: var(--p-primary-color);"></i>
                    <span class="config-title">Chart Configuration</span>
                </div>
                <div class="row align-end">
                    <div class="flex lg6 md6 sm12 xs12">
                        <div class="form-field">
                            <label for="target-field" class="form-label">Target Field</label>
                            <span class="p-input-icon-left" style="width: 100%;">
                                <i class="pi pi-tag" />
                                <Dropdown 
                                    id="target-field"
                                    v-model="selectedField" 
                                    :options="fields" 
                                    optionLabel="key"
                                    placeholder="Select a field"
                                    class="w-full"
                                />
                            </span>
                        </div>
                    </div>
                    <div class="flex lg6 md6 sm12 xs12">
                        <div class="form-field">
                            <label for="chart-type" class="form-label">Chart Type</label>
                            <span class="p-input-icon-left" style="width: 100%;">
                                <i class="pi pi-chart-pie" />
                                <Dropdown 
                                    id="chart-type"
                                    v-model="chartType" 
                                    :options="chartTypes" 
                                    placeholder="Select chart type"
                                    class="w-full"
                                />
                            </span>
                        </div>
                    </div>
                    <div class="flex lg12 md12 sm12 xs12">
                        <div class="checkbox-wrapper">
                            <Checkbox 
                                inputId="apply-filters"
                                v-model="applyFilters" 
                                :binary="true"
                            />
                            <label for="apply-filters" class="checkbox-label">Apply current filters</label>
                        </div>
                    </div>
                    <div class="flex lg12 md12 sm12 xs12">
                        <Button 
                            :disabled="!chartType || !selectedField" 
                            @click="createChart"
                            label="Generate Chart"
                            icon="pi pi-plus"
                            class="w-full"
                        />
                    </div>
                </div>
            </template>
        </Card>

        <!-- Generated Charts -->
        <div v-if="charts.length" class="charts-section">
            <div v-for="chart in charts" :key="chart.chartId" class="chart-wrapper">
                <ChartCard :chart="chart" />
            </div>
        </div>
    </Dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ChartItem, ChartTypes, InputType, ResearchFilter } from '../../data/types'
import { useRecordStore } from '../../stores/record-store';
import { useDateChart, processChartData, getChartOptions } from '../../composables/chartConfigs';
import { useColors } from '../../services/primevue/colors';
import ChartCard from '../cards/ChartCard.vue';
import Dropdown from 'primevue/dropdown';
import Checkbox from 'primevue/checkbox';
import Button from 'primevue/button';
import Card from 'primevue/card';
import Dialog from 'primevue/dialog';

const props = defineProps<{
    modelName: string,
    fields: ResearchFilter[]
    projectId: string,
    hasReference: boolean
}>()

const colors = useColors()

const fields = computed(() => {
    const fields = props.fields.map(({ key, type }) => ({ key, type }))
    if (props.hasReference) fields.push({ key: 'reference_id', type: 'select' })
    return fields
})

const selectedField = ref<{ key: string, type: InputType } | null>(null)

const chartTypes = ["line", "doughnut", "pie", "horizontal-bar"]

const recordStore = useRecordStore()
const applyFilters = ref(true)
const chartType = ref<ChartTypes | null>(null)
const charts = ref<ChartItem[]>([])
const chartId = computed(() => `${selectedField.value?.key}_${chartType}`)
const label = computed(() => `${props.modelName} by ${selectedField.value?.key} `)

watch(() => recordStore.showChartModal, () => reset())

function reset() {
    chartType.value = null
    charts.value = []
    selectedField.value = null
}

async function createChart() {
    if (!selectedField.value || !chartType.value) return;

    const fieldKey = selectedField.value.key;
    const isDate = selectedField.value.type === 'date';
    const frequencies = await recordStore.getFieldFrequencies(
        props.projectId,
        props.modelName,
        fieldKey,
        !applyFilters.value
    );

    let data, chartOptions;

    if (isDate) {
        const result = useDateChart(frequencies, fieldKey, colors.getColor('primary'));
        data = {
            labels: result.labels,
            datasets: result.datasets
        };
        chartOptions = result.options;
    } else {
        data = processChartData(frequencies, fieldKey);
        chartOptions = getChartOptions(chartType.value);
    }

    charts.value = [{
        chartId: chartId.value,
        chartOptions,
        type: chartType.value,
        data,
        label: label.value
    }];
}

</script>

<style scoped>
.modal-header-content {
    display: flex;
    align-items: center;
    gap: 1rem;
}

.header-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    background: linear-gradient(135deg, rgba(var(--va-primary-rgb), 0.15) 0%, rgba(var(--va-primary-rgb), 0.1) 100%);
    border-radius: 12px;
}

.header-text h3 {
    margin: 0;
}

.config-card {
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
    margin: 1rem 0;
}

.config-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.config-title {
    font-size: 1rem;
    font-weight: 600;
    color: var(--p-text-color);
}

.form-field {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}

.form-label {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--p-text-color);
}

.checkbox-wrapper {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.checkbox-label {
    font-size: 0.9375rem;
    color: var(--p-text-color);
    cursor: pointer;
}

.charts-section {
    margin-top: 1.5rem;
}

.chart-wrapper {
    margin-bottom: 1.5rem;
}

@media (max-width: 480px) {
    .modal-header-content {
        flex-direction: column;
        align-items: flex-start;
    }

    .header-icon {
        width: 48px;
        height: 48px;
    }
}
</style>
