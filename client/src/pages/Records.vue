<template>
    <div style="width: 100%; max-width: 100%;">
        <!-- Action Bar (Hidden when rendered inline) -->
        <div v-if="!hideActions" class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm mb-6">
            <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <!-- Left: Primary Actions -->
                <div class="flex flex-wrap items-center gap-3 flex-1">
                    <Button 
                        v-if="canManage"
                        :disabled="isArchived" 
                        severity="primary" 
                        icon="pi pi-plus" 
                        label="Add Record"
                        @click="recordStore.toggleRecordForm"
                        class="shadow-sm"
                    />
                    
                    <!-- Edit Mode Navigation -->
                    <Button 
                        v-if="canManage"
                        :disabled="isArchived"
                        @click="navigateToEditMode" 
                        icon="pi pi-pencil"
                        severity="secondary"
                        outlined
                        label="Edit Mode"
                        class="shadow-sm"
                    />
                </div>

                <!-- Right: Secondary Actions -->
                <div class="flex flex-wrap items-center gap-3">
                    <Button 
                        v-if="canManage"
                        :disabled="isArchived" 
                        @click="recordStore.toggleImportModal"
                        icon="pi pi-upload"
                        outlined
                        label="Import"
                        class="shadow-sm"
                    />
                    <Button 
                        @click="recordStore.toggleReportModal"
                        icon="pi pi-download"
                        outlined
                        label="Export"
                        class="shadow-sm"
                    />
                    <Button 
                        @click="recordStore.toggleChartModal"
                        icon="pi pi-chart-bar"
                        outlined
                        label="Chart"
                        class="shadow-sm"
                    />
                </div>
            </div>
        </div>

        <!-- Records Table -->
        <RecordDataTable :edit-mode="false" :project-id="projectId" :model-name="modelName" />
    </div>
    
    <!-- Right Sidebar -->
    <RecordSidebar>
        <RecordDetails 
            v-if="recordStore.showRecordDetails"
            :reference-model="refModel" 
            :fields="detailsFields" 
            :id-fields="detailsIDFields" 
        />
        <TSVImport 
            v-if="recordStore.showTSVImportModal"
            :model-name="modelName" 
            :project-id="projectId" 
            :ref-model="refModel" 
        />
        <RecordFormSidebar
            v-if="recordStore.showRecordForm"
            :model-name="modelName"
            :project-id="projectId"
        />
    </RecordSidebar>
    
    <!-- Other Modals -->
    <RecordDeleteModal :project-id="projectId" :model-name="modelName" />
    <ChartCreationModal :project-id="projectId" :modelName="modelName" :fields="fields" :has-reference="!!refModel" />
    <TSVExportModal :model-name="modelName" :project-id="projectId" :has-reference="!!refModel" />

</template>
<script setup lang="ts">
import { computed, ref, watch, defineAsyncComponent } from 'vue';
import { useRouter } from 'vue-router';
import { useRecordStore } from '../stores/record-store';
import { useModelStore } from '../stores/model-store';
import { useProjectStore } from '../stores/project-store';
import RecordDataTable from '../components/tables/RecordDataTable.vue';
import { useGlobalStore } from '../stores/global-store';
import Button from 'primevue/button';
import RecordSidebar from '../components/sidebars/RecordSidebar.vue';
import RecordDetails from '../components/RecordDetails.vue';
import TSVImport from '../components/TSVImport.vue';
import RecordFormSidebar from '../components/RecordFormSidebar.vue';

// Lazy load modals - only load when needed
const TSVExportModal = defineAsyncComponent(() => import('../components/modals/TSVExportModal.vue'));
const RecordDeleteModal = defineAsyncComponent(() => import('../components/modals/RecordDeleteModal.vue'));
const ChartCreationModal = defineAsyncComponent(() => import('../components/modals/ChartCreationModal.vue'));

const gStore = useGlobalStore()
const role = computed(() => gStore.user.role)
const canManage = computed(() => role.value === 'admin' || role.value === 'project_manager' || role.value === 'data_manager')

const props = withDefaults(defineProps<{
    projectId: string,
    modelName: string,
    hideActions?: boolean
}>(), {
    hideActions: false
})

const router = useRouter()
const recordStore = useRecordStore()
const projectStore = useProjectStore()
const modelStore = useModelStore()
const isArchived = computed(() => projectStore.isArchived)
const fields = computed(() => modelStore.filters)
const idFields = computed(() => modelStore.idFormat)
const refModel = computed(() => modelStore.refModel)

const total = computed(() => recordStore.total)

const detailsFields = computed(() => recordStore.isRefRecord ? refModel.value?.fields ?? [] : fields.value)
const detailsIDFields = computed(() => recordStore.isRefRecord ? refModel.value?.id_format ?? [] : idFields.value)

const offset = computed({
    get() {
        return recordStore.pagination.offset + 1
    }, set(v: number) {
        recordStore.pagination.offset = v - 1
    }
})

watch(() => props.modelName, async () => {
    await handleReset()
}, { immediate: true })

function navigateToEditMode() {
    router.push({
        name: 'records-edit',
        params: {
            projectId: props.projectId,
            modelName: props.modelName
        }
    })
}

async function handlePageUpdate(page: number) {
    offset.value = page
    await recordStore.fetchRecords(props.projectId, props.modelName)
}

async function handleReset() {
    recordStore.showRecordForm = false
    recordStore.resetForm()
    recordStore.resetSearchForm()
    recordStore.resetPagination()
    await recordStore.fetchRecords(props.projectId, props.modelName)
}


</script>

<style scoped>
/* Print styles */
@media print {
    .rounded-2xl {
        display: none;
    }
}
</style>