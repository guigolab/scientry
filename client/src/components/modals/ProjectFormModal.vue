<template>
  <Dialog 
    v-model:visible="projectStore.showProjectForm" 
    :modal="true"
    :closable="true"
    :dismissableMask="true"
    :style="{ width: '40rem' }"
    :breakpoints="{ '960px': '75vw', '640px': '90vw' }"
  >
    <template #header>
      <div class="modal-header-content">
        <div class="header-icon">
          <i class="pi pi-sitemap" style="font-size: 1.5rem;"></i>
        </div>
        <div class="header-text">
          <h3 class="va-h3 mb-1">Create New Project</h3>
          <p class="va-text-secondary mb-0">Enter basic project information. Add models later in the project page.</p>
        </div>
      </div>
    </template>

    <div class="layout va-gutter-5">
      <form ref="projectFormRef">
        <!-- Project Information Card -->
        <Card class="section-card">
          <template #content>
            <div class="section-header mb-3">
              <i class="pi pi-info-circle" style="font-size: 0.875rem; color: var(--p-primary-color);"></i>
              <span class="section-title">Project Information</span>
            </div>
            <div class="row">
              <div class="flex lg12 md12 sm12 xs12">
                <DebounceInput 
                  :loading="validating"
                  @change="handleNameChange"
                  :parent-model="form.name" 
                  placeholder="Type a name of at least 3 characters (required)"
                  label="Project Name (required)"
                  :rules="[(v: string) => v.length >= 3 || 'Name is mandatory, at least 3 characters']"
                />
              </div>
              <div class="flex lg12 md12 sm12 xs12">
                <DebounceInput 
                  placeholder="example: 1.0.0 or 1.2 (required)" 
                  label="Project Version (required)"
                  :parent-model="form.version"
                  :rules="[(v: string) => v.length > 0 || 'Version is mandatory']"
                  @change="handleVersionChange" 
                />
              </div>
              <div class="flex lg12 md12 sm12 xs12">
                <div class="form-field">
                  <label for="project-description" class="form-label">Project Description (optional)</label>
                  <InputText 
                    id="project-description"
                    placeholder="Description of the project (optional)" 
                    v-model="form.description" 
                    class="w-full"
                  />
                </div>
              </div>
            </div>
          </template>
        </Card>

        <!-- Template Warning Card -->
        <Card v-if="projectExists" class="section-card warning-card">
          <template #content>
            <div class="section-header mb-2">
              <i class="pi pi-exclamation-triangle" style="font-size: 0.875rem; color: var(--p-warning-color);"></i>
              <span class="section-title">Project Already Exists</span>
            </div>
            <p class="mb-2">
              Project '<strong>{{ projectId }}</strong>' already exists. You can use it as a template to create a new project with the same structure.
            </p>
          </template>
          <template #footer>
            <Button 
              @click="openTemplateModal" 
              severity="warning"
              icon="pi pi-copy"
              label="Use as Template"
            />
          </template>
        </Card>
      </form>
    </div>

    <template #footer>
      <div class="modal-footer">
        <Button 
          @click="closeModal"
          severity="secondary"
          outlined
          label="Cancel"
        />
        <Button 
          :loading="creating" 
          @click="handleSubmit"
          :disabled="!isFormValid || validating"
          severity="primary"
          icon="pi pi-plus"
          label="Create Project"
        />
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, onUnmounted } from 'vue'
import { useProjectStore } from '../../stores/project-store'
import { useRouter } from 'vue-router'
import { useToast } from '../../services/primevue/toast'
import ProjectService from '../../services/clients/ProjectService'
import AuthService from '../../services/clients/AuthService'
import DebounceInput from '../inputs/DebounceInput.vue'
import { AxiosError } from 'axios'
import InputText from 'primevue/inputtext'
import Card from 'primevue/card'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'

const projectStore = useProjectStore()
const router = useRouter()
const { init } = useToast()

const form = ref({
  name: '',
  version: '',
  description: ''
})

const creating = ref(false)
const validating = ref(false)
const projectExists = ref(false)

const projectId = computed(() => 
  form.value.name && form.value.version 
    ? `${trimValue(form.value.name)}_${trimValue(form.value.version)}` 
    : ''
)

const isFormValid = computed(() => {
  return form.value.name.length >= 3 && 
         form.value.version.length > 0 &&
         !projectExists.value
})

function trimValue(v: string): string {
  return v.trim().replace(/\s+/g, '')
}

let validationTimeout: NodeJS.Timeout | null = null

function handleNameChange(value: string) {
  form.value.name = value
  projectExists.value = false
  
  if (value.length >= 3 && form.value.version) {
    debounceValidation()
  }
}

function handleVersionChange(value: string) {
  form.value.version = value
  projectExists.value = false
  
  if (form.value.name.length >= 3 && value) {
    debounceValidation()
  }
}

function debounceValidation() {
  if (validationTimeout) {
    clearTimeout(validationTimeout)
  }
  
  // Don't validate if modal is closed
  if (!projectStore.showProjectForm) return
  
  validationTimeout = setTimeout(async () => {
    await validateProjectId()
  }, 500)
}

async function validateProjectId() {
  if (!form.value.name || !form.value.version) return
  
  // Prevent validation if already validating or modal is closed
  if (validating.value || !projectStore.showProjectForm) return
  
  validating.value = true
  projectExists.value = false
  projectStore.templateProject = null
  
  try {
    const { data } = await ProjectService.getProjectSchema(projectId.value)
    // If we get here, project exists
    projectStore.templateProject = data
    projectExists.value = true
  } catch (error) {
    const axiosError = error as AxiosError
    if (axiosError.response && axiosError.response.status === 404) {
      // Project doesn't exist - this is good
      projectExists.value = false
      projectStore.templateProject = null
    } else {
      console.error('Error validating project:', error)
      init({ color: 'danger', message: 'Error validating project ID' })
    }
  } finally {
    validating.value = false
  }
}

function openTemplateModal() {
  // Close create modal and open template modal
  projectStore.showProjectForm = false
  projectStore.showUseTemplateModal = true
}

async function handleSubmit() {
  if (!isFormValid.value) {
    init({ color: 'danger', message: 'Please fill all required fields correctly' })
    return
  }

  creating.value = true
  
  // Save values before resetting form
  const newProjectId = projectId.value
  
  try {
    const projectData = {
      project_id: newProjectId,
      name: trimValue(form.value.name),
      version: trimValue(form.value.version),
      description: form.value.description || '',
      models: [] // Empty models array - user will add them later
    }

    const { data } = await AuthService.createResearchProject(projectData)
    
    init({ color: 'success', message: 'Project created successfully!' })
    
    // Reset form and close modal
    resetForm()
    projectStore.showProjectForm = false
    
    // Redirect to project page
    await projectStore.getProjectSchema(newProjectId)
    router.push({ name: 'project', params: { projectId: newProjectId } })
    
  } catch (error) {
    const axiosError = error as AxiosError
    if (axiosError.response && axiosError.response.data) {
      if (Array.isArray(axiosError.response.data)) {
        axiosError.response.data.forEach((msg: string) => {
          init({ color: 'danger', message: msg })
        })
      } else {
        init({ color: 'danger', message: axiosError.response.data as string })
      }
    } else {
      init({ color: 'danger', message: 'Error creating project' })
      console.error(error)
    }
  } finally {
    creating.value = false
  }
}

function closeModal() {
  projectStore.showProjectForm = false
  resetForm()
}

function resetForm() {
  // Clear any pending validation
  if (validationTimeout) {
    clearTimeout(validationTimeout)
    validationTimeout = null
  }
  
  form.value = {
    name: '',
    version: '',
    description: ''
  }
  projectExists.value = false
  validating.value = false
  projectStore.templateProject = null
}

// Cleanup on unmount
onUnmounted(() => {
  if (validationTimeout) {
    clearTimeout(validationTimeout)
  }
})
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
  background: linear-gradient(135deg, rgba(var(--va-primary-rgb), 0.15) 0%, rgba(var(--va-primary-rgb), 0.1) 100%);
  border-radius: 12px;
}

.header-text h3 {
  margin: 0;
}

.section-card {
  border-radius: 12px;
  box-shadow: var(--shadow-sm);
  margin-bottom: 1rem;
}

.section-card:last-child {
  margin-bottom: 0;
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

.form-field {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--p-text-color);
}

.warning-card {
  border-left: 4px solid var(--p-warning-color);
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

.mb-2 {
  margin-bottom: 0.5rem;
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

