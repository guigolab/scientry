<template>
  <div class="audit-logs-page">
    <!-- Modern Toolbar -->
    <PageToolbar>
      <ToolbarGroup label="Type" icon="fa-file">
        <span class="p-input-icon-left" style="width: 100%;">
          <i class="pi pi-file" />
          <Dropdown
            v-model="searchForm.document_type"
            :options="documentTypeOptions"
            placeholder="All Types"
            class="w-full filter-select"
            showClear
          />
        </span>
      </ToolbarGroup>

      <ToolbarGroup label="Document ID" icon="fa-search">
        <span class="p-input-icon-left" style="width: 100%;">
          <i class="pi pi-search" />
          <InputText
            v-model="searchForm.document_id"
            placeholder="Search ID..."
            class="w-full filter-input"
          />
        </span>
      </ToolbarGroup>

      <ToolbarGroup label="Project" icon="fa-folder">
        <span class="p-input-icon-left" style="width: 100%;">
          <i class="pi pi-folder" />
          <Dropdown
            :options="projects"
            v-model="searchForm.project_id"
            placeholder="All Projects"
            class="w-full filter-select"
            showClear
          />
        </span>
      </ToolbarGroup>

      <ToolbarGroup label="User" icon="fa-user">
        <span class="p-input-icon-left" style="width: 100%;">
          <i class="pi pi-user" />
          <Dropdown
            :options="users"
            v-model="searchForm.user"
            placeholder="All Users"
            class="w-full filter-select"
            showClear
          />
        </span>
      </ToolbarGroup>
    </PageToolbar>

    <!-- Audit Logs Table -->
    <DataTableCard
      show-footer
      :total="auditStore.totalLogs"
      :current-page="offset"
      @update:current-page="offset = $event"
      :total-pages="Math.ceil(auditStore.totalLogs / limit)"
    >
      <DataTable
        :value="auditStore.auditLogs"
        :loading="auditStore.loading"
        class="clean-table"
        stripedRows
      >
        <Column field="timestamp.$date" header="Date">
          <template #body="{ data }">
            {{ formatDate(data['timestamp.$date']) }}
          </template>
        </Column>

        <Column field="user" header="User" />

        <Column field="action" header="Action">
          <template #body="{ data }">
            <Chip size="small" :severity="getActionColor(data.action)">
              {{ data.action }}
            </Chip>
          </template>
        </Column>

        <Column field="document_type" header="Document Type">
          <template #body="{ data }">
            <Chip size="small" severity="info">
              {{ data.document_type }}
            </Chip>
          </template>
        </Column>

        <Column field="document_id" header="Document ID" />

        <Column field="project_id" header="Project ID">
          <template #body="{ data }">
            <Chip size="small" severity="secondary">
              {{ data.project_id }}
            </Chip>
          </template>
        </Column>

        <Column field="changes" header="Changes">
          <template #body="{ data }">
            <Button
              size="small"
              @click="showChanges(data)"
              label="View Changes"
            />
          </template>
        </Column>
      </DataTable>
    </DataTableCard>

    <!-- Modals -->
    <Dialog
      v-model:visible="showChangesModal"
      :modal="true"
      :closable="true"
      :dismissableMask="true"
      header="Changes"
      :style="{ width: '70rem' }"
      :breakpoints="{ '960px': '90vw', '640px': '95vw' }"
    >
      <AuditDiff
        :previous="selectedChanges.previous_object"
        :current="selectedChanges.new_object"
      />
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import InputText from 'primevue/inputtext'
import Dropdown from 'primevue/dropdown'
import Button from 'primevue/button'
import Chip from 'primevue/chip'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Dialog from 'primevue/dialog'
import { ref, computed, reactive, watch, onMounted, defineAsyncComponent } from 'vue'
import { useAuditStore } from '../stores/audit-store'
import AuthService from '../services/clients/AuthService'
import ProjectService from '../services/clients/ProjectService'
import { PageToolbar, ToolbarGroup, DataTableCard } from '../components/layout'

// Lazy load AuditDiff - only used when viewing changes
const AuditDiff = defineAsyncComponent(() => import('../components/AuditDiff.vue'))

const auditStore = useAuditStore()
const limit = 10
const showChangesModal = ref(false)
const selectedChanges = ref<{ previous_object: Record<string, any> | null; new_object: Record<string, any> | null }>({previous_object: null, new_object: null})

const users = ref<string[]>([])
const projects = ref<string[]>([])
const searchForm = reactive({
  document_type: null as string | null,
  document_id: '',
  project_id: '',
  user: '',
})

const pagination = reactive({
  offset: 0,
  limit: 10,
})

const offset = computed({
  get() {
    return pagination.offset + 1
  },
  set(v: number) {
    pagination.offset = v - 1
  }
})

const documentTypeOptions = ['project', 'model', 'record', 'file_link']

const columns = [
  { key: 'timestamp.$date', label: 'Date' },
  { key: 'user', label: 'User' },
  { key: 'action', label: 'Action' },
  { key: 'document_type', label: 'Document Type' },
  { key: 'document_id', label: 'Document ID' },
  { key: 'project_id', label: 'Project ID' },
  { key: 'changes', label: 'Changes' }
]

function getActionColor(action: string): string {
  const colors: Record<string, string> = {
    create: 'success',
    update: 'warning',
    delete: 'danger',
    archive: 'info',
    unarchive: 'info',
    clone: 'primary',
    upload: 'success',
    download: 'info'
  }
  return colors[action] || 'primary'
}

function formatDate(date: string): string {
  return new Date(date).toLocaleString('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).split(',')[0].replace(/(\d+)\/(\d+)\/(\d+)/, '$3-$1-$2')
}

function showChanges(changes: Record<string, any>) {
  selectedChanges.value = {
    previous_object: Object.keys(changes.previous_object).length > 0 ? changes.previous_object : null,
    new_object: Object.keys(changes.new_object).length > 0 ? changes.new_object : null
  }
  showChangesModal.value = true
}

watch(() => searchForm, async () => {
  const params = {
    document_type: searchForm.document_type || undefined,
    document_id: searchForm.document_id || undefined,
    project_id: searchForm.project_id || undefined,
    user: searchForm.user || undefined
  }
  pagination.offset = 0
  await auditStore.fetchAuditLogs({...params, ...pagination})
}, { immediate: true, deep: true })

watch(() => offset.value, async () => {
  const params = {
    document_type: searchForm.document_type || undefined,
    document_id: searchForm.document_id || undefined,
    project_id: searchForm.project_id || undefined,
    user: searchForm.user || undefined
  }
  await auditStore.fetchAuditLogs({...params, ...pagination})
})


async function getUsers() {
  const {data} = await AuthService.getUsers({limit: 10000})
  users.value = data.data.map((user: any) => user.name)
}
async function getProjects() {
  const {data} = await ProjectService.getProjects({limit: 10000})
  projects.value = data.data.map((project: any) => project.project_id)
}

onMounted(async () => {
  await getUsers()
  await getProjects()
})
</script>

<style scoped>
/* Audit Logs Page */
.audit-logs-page {
  width: 100%;
}

/* Filter Controls */
.filter-select,
.filter-input {
  width: 100%;
  min-width: 180px;
}

/* Responsive */
@media (max-width: 768px) {
  .filter-select,
  .filter-input {
    min-width: 100%;
  }
}
</style>
 