<template>
    <Card>
        <template #content>
            <div class="row justify-space-between align-center">
                <div class="flex">
                    <h2 class="va-h4">{{ chart.label }}</h2>
                    <p v-if="chart.description" class="va-text-secondary">
                        {{ chart.description }}
                    </p>
                </div>
                <div class="flex">
                    <Button 
                        severity="secondary"
                        text
                        @click="downloadCanvasAsPNG(chart.chartId, `${chart.chartId}.png`)"
                        label="Download"
                    />
                </div>
            </div>
            <div style="height: 400px; margin-top: 1rem;">
                <component :is="chartComponent" ref="chart" class="va-chart" :chart-id="chart.chartId"
                    :chart-options="chart.chartOptions" :chart-data="chart.data" />
            </div>
        </template>
    </Card>
</template>
<script setup lang="ts">
import { chartTypesMap } from '../../composables/chartConfigs';
import { computed } from 'vue'
import { ChartItem } from '../../data/types';
import Card from 'primevue/card';

const emits = defineEmits(['onDelete'])

const props = defineProps<{
    chart: ChartItem
}>()

const chartComponent = computed(() => chartTypesMap[props.chart.type])

function downloadCanvasAsPNG(canvasId: string, filename: string) {
    // Get the canvas element
    const canvas = document.getElementById(canvasId) as HTMLCanvasElement;

    // Ensure the canvas exists
    if (!canvas) {
        console.error('Canvas element not found!');
        return;
    }

    // Convert canvas to data URL
    const dataURL = canvas.toDataURL('image/png');

    // Create a download link
    const link = document.createElement('a');
    link.href = dataURL;
    link.download = filename;

    // Trigger the download by simulating a click
    link.click();
}

</script>