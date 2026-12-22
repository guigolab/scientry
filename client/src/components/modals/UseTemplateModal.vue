<template>
  <Dialog 
    v-model:visible="projectStore.showUseTemplateModal" 
    :modal="true"
    :closable="true"
    :dismissableMask="true"
    :style="{ width: '50rem' }"
    :breakpoints="{ '960px': '75vw', '640px': '90vw' }"
  >
    <template #header>
      <div class="modal-header-content">
        <div class="header-icon">
          <i class="pi pi-copy" style="font-size: 1.5rem;"></i>
        </div>
        <div class="header-text">
          <h3 class="va-h3 mb-1">Use Project as Template</h3>
          <p class="va-text-secondary mb-0">Review the template project before creating a new one from it</p>
        </div>
      </div>
    </template>

    <div v-if="templateProject" class="layout va-gutter-5">
      <Card class="info-card">
        <template #content>
          <div class="section-header mb-3">
            <i class="pi pi-info-circle" style="font-size: 0.875rem; color: var(--p-info-color);"></i>
            <span class="section-title">What happens next?</span>
          </div>
          <ul class="info-list">
            <li>A new project will be created with the same models and structure</li>
            <li>You'll need to provide a new version number</li>
            <li>All model definitions will be copied to your new project</li>
            <li>Records and data are NOT copied - only the schema</li>
          </ul>
        </template>
      </Card>

      <ProjectDetailsCard :project="templateProject" />
    </div>

    <div v-else class="empty-state">
      <ProgressSpinner />
      <p class="va-text-secondary">Loading template...</p>
    </div>

    <template #footer>
      <div class="modal-footer">
        <Button 
          @click="cancel"
          severity="secondary"
          outlined
          label="Cancel"
        />
        <Button 
          :loading="loading"
          @click="confirmUseTemplate"
          severity="warning"
          icon="pi pi-copy"
          label="Use This Template"
        />
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useProjectStore } from '../../stores/project-store'
import { useToast } from '../../services/primevue/toast'
import ProjectDetailsCard from '../cards/ProjectDetailsCard.vue'
import AuthService from '../../services/clients/AuthService'
import { AxiosError } from 'axios'
import Button from 'primevue/button'
import ProgressSpinner from 'primevue/progressspinner'
import Dialog from 'primevue/dialog'
import Card from 'primevue/card'

const projectStore = useProjectStore()
const router = useRouter()
const { init } = useToast()

const templateProject = computed(() => projectStore.templateProject)
const loading = computed(() => projectStore.isLoading)

async function confirmUseTemplate() {
  if (!templateProject.value) return
  
  try {
    // Create a new project with template data
    const newVersion = prompt('Enter a new version for the cloned project:', templateProject.value.version)
    
    if (!newVersion || newVersion === templateProject.value.version) {
      init({ color: 'warning', message: 'You must provide a different version number' })
      return
    }
    
    const newProjectId = `${templateProject.value.name}_${newVersion.trim().replace(/\s+/g, '')}`
    
    const projectData = {
      project_id: newProjectId,
      name: templateProject.value.name,
      version: newVersion.trim().replace(/\s+/g, ''),
      description: templateProject.value.description || '',
      models: templateProject.value.models || []
    }
    
    const { data } = await AuthService.createResearchProject(projectData)
    
    init({ color: 'success', message: 'Project created from template successfully!' })
    
    // Close modal and reset
    projectStore.showUseTemplateModal = false
    projectStore.templateProject = null
    
    // Redirect to new project
    await projectStore.getProjectSchema(newProjectId)
    router.push({ name: 'project', params: { projectId: newProjectId } })
    
  } catch (error) {
    const axiosError = error as AxiosError
    if (axiosError.response && axiosError.response.data) {
      const message = Array.isArray(axiosError.response.data)
        ? axiosError.response.data.join(', ')
        : axiosError.response.data as string
      init({ color: 'danger', message })
    } else {
      init({ color: 'danger', message: 'Error creating project from template' })
      console.error(error)
    }
  }
}

function cancel() {
  projectStore.showUseTemplateModal = false
  projectStore.templateProject = null
  projectStore.fromTemplate = false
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
  background: linear-gradient(135deg, rgba(var(--va-warning-rgb), 0.15) 0%, rgba(var(--va-warning-rgb), 0.1) 100%);
  border-radius: 12px;
}

.header-text h3 {
  margin: 0;
}

.info-card {
  border-radius: 12px;
  box-shadow: var(--shadow-sm);
  margin-bottom: 1rem;
  border-left: 4px solid var(--va-info);
}

.section-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--va-textPrimary);
}

.info-list {
  margin: 0;
  padding-left: 1.5rem;
  color: var(--va-textPrimary);
}

.info-list li {
  margin-bottom: 0.5rem;
}

.info-list li:last-child {
  margin-bottom: 0;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1rem;
  gap: 1rem;
}

.modal-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.mb-0 {
  margin-bottom: 0;
}

.mb-1 {
  margin-bottom: 0.25rem;
}

.mb-3 {
  margin-bottom: 0.75rem;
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

