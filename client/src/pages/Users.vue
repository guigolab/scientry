<template>
    <div class="users-page">
        <!-- Modern Toolbar -->
        <PageToolbar>
            <ToolbarGroup label="Search" icon="fa-search">
                <span class="p-input-icon-left" style="width: 100%;">
                    <i class="pi pi-search" />
                    <InputText 
                        v-model="searchForm.filter" 
                        placeholder="Search by name..." 
                        class="w-full"
                    />
                </span>
            </ToolbarGroup>
        </PageToolbar>

        <!-- Users Table -->
        <DataTableCard
            show-footer
            :total="total"
            :current-page="offset"
            @update:current-page="offset = $event"
            :total-pages="Math.ceil(total / searchForm.limit)"
        >
            <DataTable 
                class="clean-table"
                stripedRows
                :loading="isLoading" 
                :value="userStore.users"
            >
                <Column field="name" header="Name">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-user" style="font-size: 0.875rem;"></i>
                            <span>Name</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <span class="user-name-cell">{{ data.name }}</span>
                    </template>
                </Column>

                <Column field="role" header="Role">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-shield" style="font-size: 0.875rem;"></i>
                            <span>Role</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <Chip size="small" :severity="getRoleColor(data.role)">
                            <i :class="getRoleIcon(data.role)" class="mr-1" style="font-size: 0.75rem;"></i>
                            {{ formatRole(data.role) }}
                        </Chip>
                    </template>
                </Column>

                <Column field="projects" header="Projects">
                    <template #header>
                        <div class="table-header">
                            <i class="pi pi-folder" style="font-size: 0.875rem;"></i>
                            <span>Projects</span>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <div class="projects-chips">
                            <Chip 
                                v-for="project in data.projects?.slice(0, 3)" 
                                :key="project" 
                                size="small"
                                severity="secondary"
                            >
                                {{ project }}
                            </Chip>
                            <Chip 
                                v-if="data.projects?.length > 3"
                                size="small"
                                severity="info"
                            >
                                +{{ data.projects.length - 3 }}
                            </Chip>
                        </div>
                    </template>
                </Column>

                <Column field="actions" header="Actions">
                    <template #header>
                        <div class="table-header table-header-center">
                            <i class="pi pi-ellipsis-h" style="font-size: 0.875rem;"></i>
                        </div>
                    </template>
                    <template #body="{ data }">
                        <div class="actions-cell">
                            <Button 
                                :disabled="data.role === 'admin' && gStore.user.role !== 'admin'"
                                @click="editUser(data)" 
                                text
                                icon="pi pi-pencil"
                                size="small"
                                v-tooltip="'Edit user'"
                            />
                            <Button 
                                :disabled="gStore.user.role !== 'admin'" 
                                @click="triggerDelete(data)"
                                text
                                icon="pi pi-trash" 
                                severity="danger"
                                size="small"
                                v-tooltip="'Delete user'"
                            />
                        </div>
                    </template>
                </Column>
            </DataTable>
        </DataTableCard>

        <!-- Modals -->
        <UserFormModal />
        <ConfirmDeleteModal @confirmDelete="deleteUser" :idToDelete="idToDelete" icon="person" />
    </div>
</template>
<script setup lang="ts">
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'
import Chip from 'primevue/chip'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { computed, reactive, ref, watch, defineAsyncComponent } from 'vue';
import { useUserStore } from '../stores/user-store'
import { useGlobalStore } from '../stores/global-store';
import { PageToolbar, ToolbarGroup, DataTableCard } from '../components/layout';

// Lazy load modals - only load when needed
const UserFormModal = defineAsyncComponent(() => import('../components/modals/UserFormModal.vue'));
const ConfirmDeleteModal = defineAsyncComponent(() => import('../components/modals/ConfirmDeleteModal.vue'));

const userStore = useUserStore()
const gStore = useGlobalStore()
const isLoading = ref(false)
const idToDelete = ref('')

const columns = [
    { key: 'name', label: 'Name', sortable: true },
    { key: 'role', label: 'Role' },
    { key: 'projects', label: 'Projects' },
    { key: 'actions', label: 'Actions' }
]

const initSearchForm = {
    offset: 0,
    filter: '',
    limit: 10,
}

const searchForm = reactive({ ...initSearchForm })

const total = computed(() => userStore.total)
const offset = computed({
    get() {
        return searchForm.offset + 1
    }, set(v: number) {
        searchForm.offset = v - 1
    }
})

watch(() => searchForm, async () => {
    await userStore.fetchUsers(searchForm)
}, { immediate: true, deep: true })


function triggerDelete(rowData: any) {
    idToDelete.value = rowData.name
    gStore.showDeleteConfirmation = !gStore.showDeleteConfirmation
}

function createUser() {
    userStore.resetUserForm()
    userStore.showForm = !userStore.showForm
}

function editUser(rowData: any) {
    userStore.nameToUpdate = rowData.name
    userStore.userForm = { ...rowData }
    userStore.showForm = !userStore.showForm
}

async function deleteUser() {
    await userStore.deleteUser(idToDelete.value)
    gStore.showDeleteConfirmation = !gStore.showDeleteConfirmation
    searchForm.filter = ""
    offset.value = 1
    await userStore.fetchUsers(searchForm)
}

function getRoleColor(role: string): string {
    const colors: Record<string, string> = {
        admin: 'danger',
        project_manager: 'warning',
        researcher: 'info'
    }
    return colors[role] || 'primary'
}

function getRoleIcon(role: string): string {
    const icons: Record<string, string> = {
        admin: 'pi pi-shield',
        project_manager: 'pi pi-users',
        researcher: 'pi pi-search'
    }
    return icons[role] || 'pi pi-user'
}

function formatRole(role: string): string {
    return role.split('_').map(word => 
        word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ')
}

</script>

<style scoped>
/* Users Page */
.users-page {
    width: 100%;
}

/* Cell Styles */
.user-name-cell {
    font-weight: 600;
    color: var(--va-primary);
}

.projects-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    max-width: 300px;
}

.actions-cell {
    display: flex;
    gap: 0.375rem;
    align-items: center;
    justify-content: center;
}

/* Utilities */
.mr-1 {
    margin-right: 0.25rem;
}

/* Responsive */
@media (max-width: 768px) {
    .projects-chips {
        max-width: 100%;
    }
}

@media (max-width: 480px) {
    .actions-cell {
        flex-direction: column;
        gap: 0.25rem;
    }
}
</style>