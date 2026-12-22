<template>
    <Dialog 
        v-model:visible="recordStore.showDeleteConfirmation" 
        :modal="true"
        :closable="true"
        :dismissableMask="true"
        :style="{ width: '32rem' }"
        :breakpoints="{ '960px': '75vw', '640px': '90vw' }"
    >
        <template #header>
            <div class="modal-header-content">
                <div class="header-icon danger-bg">
                    <i class="pi pi-trash" style="font-size: 1.5rem;"></i>
                </div>
                <div class="header-text">
                    <h3 class="va-h3 mb-1">Delete Record</h3>
                    <p class="va-text-secondary mb-0">ID: {{ idToDelete }}</p>
                </div>
            </div>
        </template>
        
        <!-- Warning Banner -->
        <div class="warning-banner">
            <i class="pi pi-exclamation-triangle" style="font-size: 1.25rem;"></i>
            <div class="warning-text">
                <span class="warning-title">This action cannot be undone</span>
                <span class="warning-subtitle">This will permanently delete the record and all related data</span>
            </div>
        </div>

        <!-- Related Records Info -->
        <Card v-if="count" class="info-card layout va-gutter-5 fluid">
            <template #content>
                <div class="info-content">
                    <i class="pi pi-link" style="font-size: 0.875rem; color: var(--p-warning-color);"></i>
                    <div class="info-details">
                        <span class="info-label">Related Records</span>
                        <Chip severity="warning" size="small">
                            {{ count }} {{ count === 1 ? 'record' : 'records' }} will be deleted
                        </Chip>
                    </div>
                </div>
            </template>
        </Card>

        <template #footer>
            <div class="modal-footer">
                <Button
                    @click="recordStore.showDeleteConfirmation = !recordStore.showDeleteConfirmation"
                    severity="secondary"
                    outlined
                    label="Cancel"
                />
                <Button 
                    :loading="loading" 
                    @click="deleteItem" 
                    severity="danger"
                    icon="pi pi-trash"
                    label="Delete Record"
                />
            </div>
        </template>
    </Dialog>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRecordStore } from '../../stores/record-store';
import AuthService from '../../services/clients/AuthService';
import { AxiosError } from 'axios';
import { useToast } from '../../services/primevue/toast';
import { useModelStore } from '../../stores/model-store';
import Button from 'primevue/button';
import Chip from 'primevue/chip';
import Dialog from 'primevue/dialog';
import Card from 'primevue/card';

const props = defineProps<{
    projectId: string,
    modelName: string,
}>()

const { init } = useToast()
const recordStore = useRecordStore()
const idToDelete = computed(() => recordStore.idToDelete)
const count = computed(() => recordStore.relatedRecordCount)
const loading = ref(false)
const modelStore = useModelStore()
async function deleteItem() {
    try {
        loading.value = true
        const { data } = await AuthService.deleteRecord(props.projectId, props.modelName, idToDelete.value)
        init({ message: `Record ${idToDelete.value} and its related records ${count.value} have been deleted` })
    } catch (err) {
        const axiosError = err as AxiosError
        const responseData = axiosError.response?.data as { message: string }
        init({ message: responseData.message, color: 'danger' })
    } finally {
        loading.value = false
        recordStore.showDeleteConfirmation = false
        recordStore.idToDelete = null
        recordStore.resetPagination()
        await recordStore.fetchRecords(props.projectId, props.modelName)
        await modelStore.getStats(props.projectId, props.modelName)
    }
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
    border-radius: 12px;
}

.danger-bg {
    background: linear-gradient(135deg, rgba(var(--va-danger-rgb), 0.15) 0%, rgba(var(--va-danger-rgb), 0.1) 100%);
}

.header-text h3 {
    margin: 0;
}

/* Warning Banner */
.warning-banner {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1rem 1.5rem;
    background: linear-gradient(135deg, rgba(var(--va-danger-rgb), 0.1) 0%, rgba(var(--va-danger-rgb), 0.05) 100%);
    border-radius: 12px;
    border-left: 4px solid var(--va-danger);
}

.warning-text {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}

.warning-title {
    font-size: 1rem;
    font-weight: 700;
    color: var(--va-danger);
}

.warning-subtitle {
    font-size: 0.875rem;
    color: var(--va-textSecondary);
}

.info-card {
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
}

.info-content {
    display: flex;
    align-items: flex-start;
    gap: 1rem;
}

.info-details {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    flex: 1;
}

.info-label {
    font-weight: 600;
    color: var(--va-textPrimary);
}

.modal-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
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

    .warning-banner {
        flex-direction: column;
        align-items: flex-start;
        text-align: left;
        padding: 1rem;
    }

    .modal-footer {
        flex-direction: column-reverse;
        gap: 0.75rem;
    }

    .modal-footer button {
        width: 100%;
    }
}
</style>
