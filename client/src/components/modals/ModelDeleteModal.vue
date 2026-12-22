<template>
    <Dialog 
        v-model:visible="modelStore.showDeleteConfirmation" 
        :modal="true"
        :closable="true"
        :dismissableMask="true"
        :style="{ width: '40rem' }"
        :breakpoints="{ '960px': '75vw', '640px': '90vw' }"
    >
        <template #header>
            <div class="modal-header-content">
                <div class="header-icon danger-bg">
                    <i class="pi pi-trash" style="font-size: 1.5rem;"></i>
                </div>
                <div class="header-text">
                    <h3 class="va-h3 mb-1">Delete Model</h3>
                    <p class="va-text-secondary mb-0">{{ modelName }}</p>
                </div>
            </div>
        </template>

        <!-- Warning Banner -->
        <div class="warning-banner">
            <i class="pi pi-exclamation-triangle" style="font-size: 1.25rem;"></i>
            <div class="warning-text">
                <span class="warning-title">Warning: This action cannot be undone</span>
                <span class="warning-subtitle">This will permanently delete the model and all associated data</span>
            </div>
        </div>

        <!-- Associated Data Section -->
        <Card v-if="hasAssociatedData" class="data-card">
            <template #content>
                <div class="section-header mb-3">
                    <i class="pi pi-database" style="font-size: 0.875rem; color: var(--p-danger-color);"></i>
                    <span class="section-title">Associated Data to be Deleted</span>
                </div>
                <div class="data-grid">
                    <div v-if="totalRecords" class="data-item">
                        <i class="pi pi-database" style="font-size: 0.875rem; color: var(--p-success-color);"></i>
                        <span>{{ totalRecords }} Records</span>
                    </div>
                    <div v-if="totalProtocols" class="data-item">
                        <i class="pi pi-file" style="font-size: 0.875rem; color: var(--p-warning-color);"></i>
                        <span>{{ totalProtocols }} Protocols</span>
                    </div>
                    <div v-if="totalImages" class="data-item">
                        <i class="pi pi-image" style="font-size: 0.875rem; color: var(--p-info-color);"></i>
                        <span>{{ totalImages }} Images</span>
                    </div>
                </div>
            </template>
        </Card>

        <!-- Dependent Models Section -->
        <Card v-if="refModels.length > 0" class="data-card">
            <template #content>
                <div class="section-header mb-3">
                    <i class="pi pi-git-branch" style="font-size: 0.875rem; color: var(--p-danger-color);"></i>
                    <span class="section-title">Dependent Models</span>
                </div>
                <p class="va-text-secondary mb-3">
                    The following models reference {{ modelName }} and will also be deleted:
                </p>
                <div class="dependent-models">
                    <Chip 
                        v-for="refModel in refModels" 
                        :key="refModel.name"
                        severity="danger"
                        size="small"
                    >
                        <i class="pi pi-cube mr-1" style="font-size: 0.75rem;"></i>
                        {{ refModel.name }}
                    </Chip>
                </div>
            </template>
        </Card>

        <!-- Confirmation Section -->
        <Card class="confirmation-card">
            <template #content>
                <div class="confirmation-content">
                    <p class="confirmation-prompt">
                        Type <strong class="model-name-highlight">{{ modelName }}</strong> to confirm deletion:
                    </p>
                    <InputText
                        v-model="confirmationText"
                        :class="{ 'p-invalid': showError, 'p-success': isConfirmed }"
                        placeholder="Enter model name"
                        class="w-full"
                    />
                    <small v-if="showError" class="p-error">Model name does not match</small>
                    <small v-else-if="isConfirmed" class="p-success">Confirmation matches</small>
                </div>
            </template>
        </Card>

        <template #footer>
            <div class="modal-footer">
                <Button
                    @click="modelStore.showDeleteConfirmation = false"
                    severity="secondary"
                    outlined
                    label="Cancel"
                />
                <Button
                    :loading="loading"
                    @click="deleteModel"
                    :disabled="!isConfirmed"
                    severity="danger"
                    icon="pi pi-trash"
                    label="Delete Model"
                />
            </div>
        </template>
    </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import AuthService from '../../services/clients/AuthService';
import { AxiosError } from 'axios';
import { useToast } from '../../services/primevue/toast';
import { useModelStore } from '../../stores/model-store';
import { useProjectStore } from '../../stores/project-store';
import { useRouter } from 'vue-router';
import InputText from 'primevue/inputtext';
import Card from 'primevue/card';
import Button from 'primevue/button';
import Chip from 'primevue/chip';
import Dialog from 'primevue/dialog';

const props = defineProps<{
    projectId: string,
    modelName: string,
}>()

const { init } = useToast()
const modelStore = useModelStore()
const projectStore = useProjectStore()
const router = useRouter()

const loading = ref(false)
const confirmationText = ref('')

const refModels = computed(() => projectStore.models.filter(({ reference_model }) => reference_model === props.modelName))
const totalRecords = computed(() => modelStore.records)
const totalProtocols = computed(() => modelStore.protocols)
const totalImages = computed(() => modelStore.images)

const hasAssociatedData = computed(() => totalRecords.value > 0 || totalProtocols.value > 0 || totalImages.value > 0)
const isConfirmed = computed(() => confirmationText.value === props.modelName)
const showError = computed(() => confirmationText.value !== '' && !isConfirmed.value)

async function deleteModel() {
    if (!isConfirmed.value) return

    try {
        loading.value = true
        await AuthService.deleteModel(props.projectId, props.modelName)
        
        const message = refModels.value.length > 0 
            ? `Model ${props.modelName} and its ${refModels.value.length} dependent models have been deleted`
            : `Model ${props.modelName} has been deleted`
            
        init({ message, color: 'success' })
        
        // Refresh project schema to update sidebar
        await projectStore.getProjectSchema(props.projectId)
        
        modelStore.showDeleteConfirmation = false
        router.push({ name: 'project', params: { projectId: props.projectId } })
    } catch (err) {
        const axiosError = err as AxiosError
        const responseData = axiosError.response?.data as { message: string }
        init({ message: responseData.message, color: 'danger' })
    } finally {
        loading.value = false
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

/* Data Cards */
.data-card,
.confirmation-card {
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
}

.section-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.section-title {
    font-size: 1rem;
    font-weight: 600;
    color: var(--p-text-color);
}

.p-success {
    color: var(--p-success-color);
}

.confirmation-content {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}

.data-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 0.75rem;
}

.data-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem;
    background: rgba(var(--va-background-element-rgb), 0.5);
    border-radius: 8px;
    transition: all 0.3s ease;
}

.data-item:hover {
    background: rgba(var(--va-background-element-rgb), 0.8);
    transform: translateX(2px);
}

.dependent-models {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
}

/* Confirmation Section */
.confirmation-content {
    display: flex;
    flex-direction: column;
    gap: 1rem;
}

.confirmation-prompt {
    margin: 0;
    font-size: 0.9375rem;
    color: var(--va-textPrimary);
}

.model-name-highlight {
    color: var(--va-danger);
    font-weight: 700;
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

    .data-grid {
        grid-template-columns: 1fr;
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