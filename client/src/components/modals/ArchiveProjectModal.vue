<template>
    <Dialog 
        v-model:visible="projectStore.showArchiveModal" 
        :modal="true"
        :closable="true"
        :dismissableMask="true"
        :style="{ width: '32rem' }"
        :breakpoints="{ '960px': '75vw', '640px': '90vw' }"
    >
        <template #header>
            <div class="modal-header-content">
                <div class="header-icon" :class="archive ? 'warning-bg' : 'success-bg'">
                    <i :class="archive ? 'pi pi-lock' : 'pi pi-unlock'" style="font-size: 1.5rem;"></i>
                </div>
                <div class="header-text">
                    <h3 class="va-h3 mb-1">{{ header }}</h3>
                    <p class="va-text-secondary mb-0">Project: {{ projectId }}</p>
                </div>
            </div>
        </template>
        
        <Card class="info-card layout va-gutter-5 fluid">
            <template #content>
                <div class="info-content">
                    <i :class="archive ? 'pi pi-info-circle' : 'pi pi-check-circle'" 
                            :style="`font-size: 0.875rem; color: var(--p-${archive ? 'warning' : 'success'}-color);`"></i>
                    <p class="description-text">{{ description }}</p>
                </div>
            </template>
        </Card>
        
        <template #footer>
            <div class="modal-footer">
                <Button 
                    @click="projectStore.showArchiveModal = false"
                    outlined
                    severity="secondary"
                    label="Cancel"
                />
                <Button 
                    :loading="loading" 
                    @click="archiveProject" 
                    :severity="archive ? 'warning' : 'success'"
                    :icon="archive ? 'pi pi-lock' : 'pi pi-unlock'"
                    :label="btnLabel"
                />
            </div>
        </template>
    </Dialog>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useToast } from '../../services/primevue/toast';
import AuthService from '../../services/clients/AuthService';
import { catchError } from '../../composables/toastMessages';
import { useProjectStore } from '../../stores/project-store';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Card from 'primevue/card';

const props = defineProps<{
    projectId: string,
    archive: boolean,
}>()


const { init } = useToast()
const projectStore = useProjectStore()
const loading = ref(false)

const projectStateText = computed(() => {
    return props.archive
        ? {
            header: 'Archiving project',
            btnLabel: 'Archive Project',
            description: 'When a project is archived, it becomes read-only. You can still view all its details and history, but editing, updating, or uploading new content will be disabled until the project is unarchived.',
            request: AuthService.archiveProject
        }
        : {
            header: 'Activating project',
            btnLabel: 'Activate Project',
            description: 'When a project is unarchived, it returns to editable mode. You will be able to update its details, upload new content, and make any necessary changes.',
            request: AuthService.unarchiveProject
        }
})

const header = computed(() => projectStateText.value.header)
const btnLabel = computed(() => projectStateText.value.btnLabel)
const description = computed(() => projectStateText.value.description)
const request = computed(() => projectStateText.value.request)

async function archiveProject() {
    try {
        loading.value = true
        const { data } = await request.value(props.projectId)
        init({ message: data.message })
    } catch (err) {
        catchError(err)
    } finally {
        loading.value = false
        await projectStore.getProjectSchema(props.projectId)
        await projectStore.getProjectStatus(props.projectId)
        projectStore.showArchiveModal = !projectStore.showArchiveModal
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

.warning-bg {
    background: linear-gradient(135deg, rgba(var(--va-warning-rgb), 0.15) 0%, rgba(var(--va-warning-rgb), 0.1) 100%);
}

.success-bg {
    background: linear-gradient(135deg, rgba(var(--va-success-rgb), 0.15) 0%, rgba(var(--va-success-rgb), 0.1) 100%);
}

.header-text h3 {
    margin: 0;
}

.info-card {
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
}

.info-content {
    display: flex;
    gap: 1rem;
    align-items: flex-start;
}

.description-text {
    margin: 0;
    line-height: 1.6;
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

    .modal-footer {
        flex-direction: column-reverse;
        gap: 0.75rem;
    }

    .modal-footer button {
        width: 100%;
    }
}
</style>