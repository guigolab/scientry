<template>
    <div class="projects-page">
        <!-- Modern Toolbar -->
        <PageToolbar>
            <ToolbarGroup label="Search" icon="fa-search">
                <span class="p-input-icon-left" style="width: 100%;">
                    <i class="pi pi-search" />
                    <InputText 
                        v-model="searchForm.filter" 
                        placeholder="Search by name or description..." 
                        class="w-full"
                    />
                </span>
            </ToolbarGroup>
            
            <ToolbarGroup label="Status" icon="fa-filter">
                <ToggleButton
                    v-model="searchForm.archived"
                    :options="statusOptions"
                    optionLabel="label"
                    optionValue="value"
                    class="w-full"
                />
            </ToolbarGroup>
        </PageToolbar>

        <!-- Projects Table -->
        <DataTableCard
            show-footer
            :total="total"
            :current-page="offset"
            @update:current-page="offset = $event"
            :total-pages="Math.ceil(total / limit)"
        >
            <DataTable 
                stripedRows
                @row-click="goToProject" 
                :value="projects"
                class="clean-table"
            >
                <Column field="name" header="Name">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-folder" style="font-size: 0.875rem;"></i>
                            <span>Name</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <div class="name-cell">
                            <i class="pi pi-folder mr-2" style="font-size: 0.875rem; color: var(--p-primary-color);"></i>
                            <span class="name-text">{{ data.name }}</span>
                        </div>
                    </template>
                </Column>

                <Column field="description" header="Description">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-align-left" style="font-size: 0.875rem;"></i>
                            <span>Description</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <span class="description-cell">{{ data.description || '—' }}</span>
                    </template>
                </Column>
                <Column field="description" header="Description">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-align-left" style="font-size: 0.875rem;"></i>
                            <span>Description</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <span class="description-cell">{{ data.description || '—' }}</span>
                    </template>
                </Column>                <Column field="description" header="Description">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-align-left" style="font-size: 0.875rem;"></i>
                            <span>Description</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <span class="description-cell">{{ data.description || '—' }}</span>
                    </template>
                </Column>                <Column field="description" header="Description">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-align-left" style="font-size: 0.875rem;"></i>
                            <span>Description</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <span class="description-cell">{{ data.description || '—' }}</span>
                    </template>
                </Column>                <Column field="description" header="Description">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-align-left" style="font-size: 0.875rem;"></i>
                            <span>Description</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <span class="description-cell">{{ data.description || '—' }}</span>
                    </template>
                </Column>                <Column field="description" header="Description">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-align-left" style="font-size: 0.875rem;"></i>
                            <span>Description</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <span class="description-cell">{{ data.description || '—' }}</span>
                    </template>
                </Column>                <Column field="description" header="Description">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-align-left" style="font-size: 0.875rem;"></i>
                            <span>Description</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <span class="description-cell">{{ data.description || '—' }}</span>
                    </template>
                </Column>                <Column field="description" header="Description">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-align-left" style="font-size: 0.875rem;"></i>
                            <span>Description</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <span class="description-cell">{{ data.description || '—' }}</span>
                    </template>
                </Column>                <Column field="description" header="Description">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-align-left" style="font-size: 0.875rem;"></i>
                            <span>Description</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <span class="description-cell">{{ data.description || '—' }}</span>
                    </template>
                </Column>
                <Column field="version" header="Version">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-tag" style="font-size: 0.875rem;"></i>
                            <span>Version</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <Chip size="small" severity="info" outlined>
                            v{{ data.version }}
                        </Chip>
                    </template>
                </Column>

                <Column field="archived" header="Status">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-info-circle" style="font-size: 0.875rem;"></i>
                            <span>Status</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <Chip 
                            size="small" 
                            :severity="data.archived ? 'warning' : 'success'"
                            class="status-chip"
                        >
                            <i 
                                :class="data.archived ? 'pi pi-lock' : 'pi pi-check-circle'" 
                                style="font-size: 0.75rem;" 
                            />
                            {{ data.archived ? 'Archived' : 'Active' }}
                        </Chip>
                    </template>
                </Column>

                <Column field="actions" header="Actions">
                    <template #header>
                        <div class="table-header table-header-center">
                            <i class="pi pi-ellipsis-h" style="font-size: 0.875rem;"></i>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <div class="actions-cell" @click.stop>
                            <Button
                                size="small"
                                text
                                icon="pi pi-copy"
                                @click="useAsTemplate(data)"
                                v-tooltip="'Use as template'"
                            />
                        </div>
                    </template>
                </Column>
            </DataTable>
        </DataTableCard>

        <!-- Modals -->
        <ProjectFormModal />
        <UseTemplateModal />
    </div>
</template>

<script setup lang="ts">
import InputText from 'primevue/inputtext'
import ToggleButton from 'primevue/togglebutton'
import Chip from 'primevue/chip'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { computed, reactive, watch, defineAsyncComponent } from 'vue';
import { useRouter } from 'vue-router';
import { useProjectStore } from '../stores/project-store';
import { useGlobalStore } from '../stores/global-store';
import { PageToolbar, ToolbarGroup, DataTableCard } from '../components/layout';

// Lazy load modals - only load when needed
const ProjectFormModal = defineAsyncComponent(() => import('../components/modals/ProjectFormModal.vue'));
const UseTemplateModal = defineAsyncComponent(() => import('../components/modals/UseTemplateModal.vue'));

const statusOptions = [
    { label: 'Active', value: false },
    { label: 'Archived', value: true }
]

const columns = computed(() => {
    const baseColumns = [
        { key: 'name', label: 'Name', sortable: true },
        { key: 'description', label: 'Description' },
        { key: 'version', label: 'Version' },
        { key: 'archived', label: 'Status' }
    ]
    
    // Add actions column for admins and project managers
    if (user.value.role === 'admin' || user.value.role === 'project_manager') {
        baseColumns.push({ key: 'actions', label: 'Actions' })
    }
    
    return baseColumns
})

const router = useRouter()
const projectStore = useProjectStore()
const globalStore = useGlobalStore()
const user = computed(() => globalStore.user)
const limit = 10
const searchForm = reactive({
    offset: 0,
    filter: '',
    limit: 10,
    archived: false,
})

const offset = computed({
    get() {
        return searchForm.offset + 1
    }, set(v: number) {
        searchForm.offset = v - 1
    }
})

const total = computed(() => projectStore.total)
const projects = computed(() => projectStore.projects)

function useAsTemplate(project: any) {
    // Set the selected project as template and open the modal
    projectStore.showUseTemplateModal = true
}

async function goToProject(payload: any) {
    const { row } = payload
    const projectId = row.rowData.project_id
    await projectStore.getProjectSchema(projectId)
    router.push({ name: 'project', params: { projectId } })
}

watch(() => searchForm, async () => {
    const {role, name} = user.value
    await projectStore.getProjects(searchForm, role, name)
}, { immediate: true, deep: true })
</script>

<style scoped>
/* Projects Page */
.projects-page {
    width: 100%;
}

/* Cell Styles */
.name-cell {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.name-text {
    font-weight: 600;
    color: var(--va-primary);
}

.clean-table :deep(tbody tr:hover) .name-text {
    color: var(--va-secondary);
}

.description-cell {
    color: var(--va-text-secondary);
    font-size: 0.875rem;
}

.status-chip {
    font-weight: 500;
}

.actions-cell {
    display: flex;
    align-items: center;
    justify-content: center;
}

/* Utilities */
.mr-2 {
    margin-right: 0.5rem;
}
</style>

