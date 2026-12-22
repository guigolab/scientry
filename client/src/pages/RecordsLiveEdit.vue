<template>
    <div class="records-live-edit">
        <!-- Main Content Area -->
        <MainContent>
            <div class="edit-container">
                <!-- Live Edit Header -->
                <PageHeader
                    variant="project"
                    :title="`Live Editing: ${modelName}`"
                    description="Changes are saved instantly to the database. Click any cell to edit."
                    :badges="headerBadges"
                >
                    <template #breadcrumbs>
                        <div class="breadcrumb-section">
                            <Button
                                @click="navigateBack"
                                outlined
                                icon="pi pi-arrow-left"
                                size="small"
                                severity="secondary"
                                label="Back to Records"
                                class="back-button-inline"
                            />
                            <Breadcrumbs 
                                :project-id="projectId"
                                :project-name="projectStore.schema?.name"
                                :model-name="modelName"
                            />
                        </div>
                    </template>
                    <template #actions>
                        <div class="action-buttons">
                            <Button 
                                @click="navigateBack"
                                severity="danger" 
                                icon="pi pi-times"
                                label="Exit Edit Mode"
                            />
                        </div>
                    </template>
                </PageHeader>

                <!-- Live Edit Status Bar -->
                <div class="alert alert-warning alert-border-left status-bar">
                    <div class="alert-icon">
                        <i class="pi pi-exclamation-triangle"></i>
                    </div>
                    <div class="status-content">
                        <span class="status-title">Live Editing Mode Active</span>
                        <span class="status-description">
                            All changes are saved automatically. Editing 
                            <strong>{{ total }}</strong> {{ total === 1 ? 'record' : 'records' }} 
                            in <strong>{{ projectStore.schema?.name || projectId }}</strong> project.
                        </span>
                    </div>
                </div>

                <!-- Compact Action Bar -->
                <div class="edit-action-bar">
                    <div class="action-bar-left">
                        <Chip severity="success" size="large">
                            <i class="pi pi-circle pulse-icon mr-2" style="font-size: 0.5rem;"></i>
                            Live Updates
                        </Chip>
                        <span class="va-text-secondary">
                            {{ total }} {{ total === 1 ? 'record' : 'records' }}
                        </span>
                    </div>
                    
                    <div class="action-bar-right">
                        <Button 
                            @click="recordStore.toggleRecordForm"
                            icon="pi pi-plus" 
                            severity="primary"
                            size="small"
                            label="Add Record"
                        />
                        <Button 
                            @click="recordStore.toggleImportModal"
                            icon="pi pi-upload"
                            outlined
                            size="small"
                            label="Import"
                        />
                    </div>
                </div>

                <!-- Compact Edit Table -->
                <DataTableCard
                    show-footer
                    :total="total"
                    :current-page="offset"
                    @update:current-page="handlePageUpdate"
                    :total-pages="Math.ceil(total / recordStore.pagination.limit)"
                >
                    <RecordDataTable 
                        :edit-mode="true" 
                        :project-id="projectId" 
                        :model-name="modelName" 
                    />
                </DataTableCard>
            </div>
        </MainContent>

        <!-- Modals -->
        <RecordDeleteModal :project-id="projectId" :model-name="modelName" />
        <RecordDetailsModal :reference-model="refModel" :fields="fields" :id-fields="idFields" />
        <TSVImportModal :model-name="modelName" :project-id="projectId" :ref-model="refModel" />
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, defineAsyncComponent } from 'vue';
import { useRouter } from 'vue-router';
import { useRecordStore } from '../stores/record-store';
import { useModelStore } from '../stores/model-store';
import { useProjectStore } from '../stores/project-store';
import RecordDataTable from '../components/tables/RecordDataTable.vue';
import { PageHeader, MainContent, DataTableCard, Breadcrumbs } from '../components/layout';
import Button from 'primevue/button';
import Chip from 'primevue/chip';

// Lazy load modals
const RecordDetailsModal = defineAsyncComponent(() => import('../components/modals/RecordDetailsModal.vue'));
const RecordDeleteModal = defineAsyncComponent(() => import('../components/modals/RecordDeleteModal.vue'));
const TSVImportModal = defineAsyncComponent(() => import('../components/modals/TSVImportModal.vue'));

const props = defineProps<{
    projectId: string,
    modelName: string,
}>()

const router = useRouter()
const recordStore = useRecordStore()
const projectStore = useProjectStore()
const modelStore = useModelStore()

const fields = computed(() => modelStore.filters)
const idFields = computed(() => modelStore.idFormat)
const refModel = computed(() => modelStore.refModel)
const total = computed(() => recordStore.total)
const models = computed(() => projectStore.models)

const offset = computed({
    get() {
        return recordStore.pagination.offset + 1
    }, 
    set(v: number) {
        recordStore.pagination.offset = v - 1
    }
})

const headerBadges = computed(() => {
    return [
        { label: 'Live Edit', color: 'danger', icon: 'fa-circle' },
        { label: projectStore.schema?.name || props.projectId, color: 'info' },
    ]
})

// Initialize project and model data
watch(() => props.projectId, async () => {
    await projectStore.getProjectSchema(props.projectId)
    if (models.value && models.value.length > 0 && props.modelName) {
        modelStore.setModel(models.value, props.modelName)
        await modelStore.getStats(props.projectId, props.modelName)
    }
}, { immediate: true })

watch(() => props.modelName, async () => {
    if (models.value && models.value.length > 0) {
        modelStore.setModel(models.value, props.modelName)
        await modelStore.getStats(props.projectId, props.modelName)
    }
    recordStore.showRecordForm = false
    recordStore.resetForm()
    recordStore.resetSearchForm()
    recordStore.resetPagination()
    await recordStore.fetchRecords(props.projectId, props.modelName)
}, { immediate: true })

async function handlePageUpdate(page: number) {
    offset.value = page
    await recordStore.fetchRecords(props.projectId, props.modelName)
}

function navigateBack() {
    router.push({
        name: 'records',
        params: {
            projectId: props.projectId,
            modelName: props.modelName
        }
    })
}
</script>

<style scoped>
/* Live Edit Container */
.records-live-edit {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
}

.edit-container {
    max-width: 100%;
}

/* Breadcrumb Section */
.breadcrumb-section {
    display: flex;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
}

.back-button-inline {
    flex-shrink: 0;
}

/* Status Bar */
.status-bar {
    margin-bottom: 1.5rem;
    border-left-width: 4px;
}

.status-content {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}

.status-title {
    font-size: 1rem;
    font-weight: 600;
    color: var(--va-text-primary);
}

.status-description {
    font-size: 0.875rem;
    color: var(--va-text-secondary);
}

.status-description strong {
    color: var(--va-text-primary);
    font-weight: 600;
}

/* Compact Action Bar */
.edit-action-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem 1rem;
    background: var(--va-background-element);
    border-radius: 8px;
    margin-bottom: 1.5rem;
    gap: 1rem;
    flex-wrap: wrap;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.action-bar-left,
.action-bar-right {
    display: flex;
    align-items: center;
    gap: 0.75rem;
}

.action-bar-left {
    flex: 1;
}

/* Pulse Icon Animation */
.pulse-icon {
    animation: pulse-dot 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

@keyframes pulse-dot {
    0%, 100% {
        opacity: 1;
    }
    50% {
        opacity: 0.5;
    }
}

/* Utilities */
.mr-2 {
    margin-right: 0.5rem;
}

.action-buttons {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
}

/* Responsive Design */
@media (max-width: 768px) {
    .breadcrumb-section {
        flex-direction: column;
        align-items: stretch;
        gap: 0.75rem;
    }

    .back-button-inline {
        width: 100%;
    }

    .edit-action-bar {
        flex-direction: column;
        align-items: stretch;
        padding: 0.75rem;
    }

    .action-bar-left,
    .action-bar-right {
        width: 100%;
        flex-direction: column;
    }

    .action-bar-right :deep(.va-button) {
        width: 100%;
        justify-content: center;
    }

    .status-bar {
        margin-bottom: 1rem;
    }

    .action-buttons {
        width: 100%;
    }

    .action-buttons button {
        flex: 1;
    }
}

@media (max-width: 480px) {
    .edit-action-bar {
        padding: 0.625rem;
        gap: 0.625rem;
    }

    .action-bar-left,
    .action-bar-right {
        gap: 0.5rem;
    }

    .status-content {
        gap: 0.375rem;
    }

    .status-title {
        font-size: 0.9375rem;
    }

    .status-description {
        font-size: 0.8125rem;
    }
}

/* Print styles */
@media print {
    .edit-action-bar,
    .status-bar,
    .action-buttons {
        display: none;
    }
}
</style>

