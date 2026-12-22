<template>
    <Dialog 
        v-model:visible="gStore.showDeleteConfirmation" 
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
                    <h3 class="va-h3 mb-1">Confirm Deletion</h3>
                    <p class="va-text-secondary mb-0">{{ idToDelete }}</p>
                </div>
            </div>
        </template>
        
        <div class="warning-banner">
            <i class="pi pi-exclamation-triangle" style="font-size: 1.25rem;"></i>
            <div class="warning-text">
                <span class="warning-title">This will permanently delete the object</span>
                <span class="warning-subtitle">This action cannot be undone</span>
            </div>
        </div>
        
        <template #footer>
            <div class="modal-footer">
                <Button 
                    @click="gStore.showDeleteConfirmation = false"
                    severity="secondary"
                    outlined
                    label="Cancel"
                />
                <Button 
                    @click="emits('confirmDelete')" 
                    severity="danger"
                    icon="pi pi-check"
                    label="Confirm Delete"
                />
            </div>
        </template>
    </Dialog>
</template>
<script setup lang="ts">
import { useGlobalStore } from '../../stores/global-store'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'

const gStore = useGlobalStore()

const props = defineProps<{
    idToDelete: string,
}>()

const emits = defineEmits(['confirmDelete'])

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

.warning-banner {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1rem 1.5rem;
    background: linear-gradient(135deg, rgba(var(--va-danger-rgb), 0.1) 0%, rgba(var(--va-danger-rgb), 0.05) 100%);
    border-radius: 12px;
    border-left: 4px solid var(--va-danger);
    margin: 1rem 0;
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
