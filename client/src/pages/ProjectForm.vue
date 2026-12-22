<template>
    <div class="project-form-page">
        <!-- Page Header -->
        <div class="mb-8 rounded-2xl">
            <div class="flex flex-col">
                <h1 class="text-5xl font-bold text-slate-900 mb-2">
                    Create Project
                </h1>
                <p class="text-slate-600">
                    Define your project information and configure your data models
                </p>
            </div>
        </div>

        <!-- Main Project Form Content -->
        <div class="w-full">
            <div class="relative">
                <div v-if="isLoading"
                    class="absolute inset-0 z-50 flex items-center justify-center bg-white/80 backdrop-blur-sm">
                    <ProgressSpinner />
                </div>
                <form>
                    <div class="flex flex-col gap-6">
                        <!-- Project Information Form -->
                        <div class="custom-card rounded-2xl border-2 border-slate-200 shadow-sm">
                            <div class="custom-card-content">
                                <div class="flex items-center gap-4 pb-6 mb-4 border-b-2 border-slate-200">
                                    <i class="pi pi-info-circle text-xl text-slate-600"></i>
                                    <div>
                                        <h2 class="text-xl font-semibold text-slate-900 mb-1">Project Information</h2>
                                        <p class="text-slate-600 mb-0">
                                            Enter the name and version of your project. The combination must be unique.
                                        </p>
                                    </div>
                                </div>

                                <div class="flex flex-col gap-6 mt-6">
                                    <div class="w-full">
                                        <DebounceInput placeholder="Enter project name (min. 3 characters)"
                                            :parent-model="projectStore.projectForm.name" label="Project Name"
                                            :rules="[(v: string) => v.length >= 3 || 'Name must be at least 3 characters']"
                                            @change="handleName">
                                            <template #prepend>
                                                <i class="pi pi-sitemap text-sm"></i>
                                            </template>
                                        </DebounceInput>
                                    </div>

                                    <div class="w-full">
                                        <DebounceInput placeholder="e.g., 1.0.0 or 1.2" label="Project Version"
                                            :parent-model="projectStore.projectForm.version" :rules="[
                                                (v: string) => v.length > 0 || 'Version is required'
                                            ]" @change="handleVersion">
                                            <template #prepend>
                                                <i class="pi pi-tag text-sm"></i>
                                            </template>
                                        </DebounceInput>
                                    </div>

                                    <div class="w-full">
                                        <label for="description"
                                            class="flex items-center text-sm font-semibold text-slate-900 mb-2">
                                            <i class="pi pi-align-left mr-2"></i>
                                            Project Description
                                        </label>
                                        <Textarea id="description" placeholder="Describe your project (optional)"
                                            v-model="projectStore.projectForm.description" :rows="3" :autoResize="true"
                                            class="w-full" />
                                    </div>
                                </div>

                                <!-- Error Alert -->
                                <Transition name="alert-fade">
                                    <div v-if="projectStore.projectIdExists"
                                        class="mt-8 p-6 bg-gradient-to-br from-red-50 to-red-50/50 rounded-xl border-l-4 border-red-500 flex flex-col gap-6 shadow-sm md:flex-row">
                                        <div
                                            class="flex-shrink-0 w-12 h-12 flex items-center justify-center rounded-xl">
                                            <i class="pi pi-times-circle"
                                                style="font-size: 1.5rem; color: var(--p-danger-color);"></i>
                                        </div>
                                        <div class="flex-1">
                                            <h6 class="text-red-700 font-bold mb-2">Project '{{ mergedId }}' already
                                                exists!</h6>
                                            <p class="text-slate-700 mb-0 text-[0.9375rem]">
                                                A project with this name and version combination already exists. Please
                                                choose a different name or
                                                version.
                                            </p>
                                        </div>
                                    </div>
                                </Transition>
                            </div>
                        </div>

                        <!-- Models Form -->
                        <div class="models-form-container">
                            <!-- Main Content -->
                            <div class="custom-card rounded-2xl border-2 border-slate-200 shadow-sm">
                                <div class="custom-card-content">
                                    <div class="flex items-center gap-4 pb-6 mb-4 border-b-2 border-slate-200">
                                        <i class="pi pi-box text-xl text-emerald-600"></i>
                                        <div>
                                            <h2 class="text-xl font-semibold text-slate-900 mb-1">Models</h2>
                                            <p class="text-slate-600 mb-0">
                                                Define your data models. Each model represents a TSV file structure and
                                                can reference other
                                                models.
                                            </p>
                                        </div>
                                    </div>

                                    <!-- Empty State -->
                                    <Transition name="alert-fade">
                                        <div v-if="!models.length"
                                            class="flex flex-col items-center justify-center py-12 px-8 text-center">
                                            <div
                                                class="w-24 h-24 flex items-center justify-center bg-gradient-to-br from-emerald-50 to-emerald-50/50 rounded-full mb-6 text-emerald-600">
                                                <i class="pi pi-box text-5xl"></i>
                                            </div>
                                            <h3 class="text-lg font-semibold text-slate-900 mb-2">No models added yet
                                            </h3>
                                            <p class="text-slate-600 mb-6">Add at least one model to continue</p>
                                            <Button @click="addModel" icon="pi pi-plus" severity="primary" size="large"
                                                label="Add Your First Model" />
                                        </div>
                                    </Transition>

                                    <!-- Models List -->
                                    <div v-if="models.length" class="flex flex-col gap-4">
                                        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                            <div v-for="(model, index) in models" :key="model.name || `model-${index}`"
                                                :class="`custom-card rounded-xl border-2 shadow-sm model-card ${isModelValid(model) ? 'border-success' : 'border-danger'}`">
                                                <div class="custom-card-content p-5">
                                                    <div class="flex items-start justify-between mb-4">
                                                        <div class="flex items-center gap-3 flex-1">
                                                            <i :class="isModelValid(model) ? 'pi pi-check-circle' : 'pi pi-exclamation-circle'"
                                                                :style="`font-size: 1.5rem; color: var(--p-${isModelValid(model) ? 'success' : 'danger'}-color);`"></i>
                                                            <div class="flex-1 min-w-0">
                                                                <h3
                                                                    class="text-lg font-semibold text-slate-900 mb-1 truncate">
                                                                    {{ model.name || `Model ${index + 1}` }}
                                                                </h3>
                                                                <p v-if="model.description"
                                                                    class="text-sm text-slate-600 line-clamp-2 mb-0">
                                                                    {{ model.description }}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div
                                                        class="flex items-center justify-between pt-4 border-t-2 border-slate-200">
                                                        <div class="flex items-center gap-2">
                                                            <Chip :severity="isModelValid(model) ? 'success' : 'danger'"
                                                                :label="isModelValid(model) ? 'Valid' : 'Invalid'"
                                                                size="small" />
                                                            <span class="text-xs text-slate-500">
                                                                {{ model.fields.length }} {{ model.fields.length === 1 ?
                                                                'attribute' :
                                                                'attributes' }}
                                                            </span>
                                                        </div>
                                                        <div class="flex items-center gap-2">
                                                            <Button text icon="pi pi-pencil" severity="secondary"
                                                                size="small" @click="editModel(index)"
                                                                v-tooltip="'Edit Model'" />
                                                            <Button text icon="pi pi-trash" severity="danger"
                                                                size="small" @click="confirmDeleteModel(index)"
                                                                v-tooltip="'Delete Model'" />
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <!-- Add Model Button -->
                                        <Button @click="addModel" icon="pi pi-plus" outlined severity="primary"
                                            class="w-full mt-2" label="Add Another Model" />
                                    </div>
                                </div>
                            </div>

                        </div>

                        <!-- Submit Button -->
                        <div class="mt-8 p-6 bg-slate-50 rounded-xl border border-slate-200 flex justify-end">
                            <Button @click="submitProject" severity="success" icon="pi pi-check" label="Create Project"
                                size="large" />
                        </div>
                    </div>
                </form>
            </div>
        </div>
        <ConfirmDialog />
    </div>
</template>
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useForm } from '../services/primevue/form'
import { useToast } from '../services/primevue/toast'
import { useProjectStore } from '../stores/project-store'
import { useModelStore } from '../stores/model-store'
import { AxiosError } from 'axios'
import AuthService from '../services/clients/AuthService'
import ProjectService from '../services/clients/ProjectService'
import { ResearchModel } from '../data/types'
import Button from 'primevue/button'
import ProgressSpinner from 'primevue/progressspinner'
import Textarea from 'primevue/textarea'
import Chip from 'primevue/chip'
import DebounceInput from '../components/inputs/DebounceInput.vue'
import { useConfirm } from 'primevue/useconfirm'
import ConfirmDialog from 'primevue/confirmdialog'

const router = useRouter()
const projectStore = useProjectStore()
const modelStore = useModelStore()
const { init } = useToast()
const { validate } = useForm()
const confirm = useConfirm()

const isLoading = ref(false)
const projectInfoLoading = ref(false)

const mergedId = computed(() => `${projectStore.projectForm.name}_${projectStore.projectForm.version}`)
const models = computed(() => projectStore.projectForm.models)

async function handleName(v: string) {
    await updateProjectAndValidate('name', v)
}

async function handleVersion(v: string) {
    await updateProjectAndValidate('version', v)
}

function trimmedValue(v: string) {
    return v.trim().replace(' ', '')
}

async function updateProjectAndValidate(
    field: 'name' | 'version',
    value: string
) {
    projectStore.projectForm[field] = trimmedValue(value)
    const { name, version } = projectStore.projectForm

    // Validate field-specific conditions.
    if (field === 'name' && name.length < 3) return
    if (field === 'version' && !version) return

    // When both fields are truthy, validate the project.
    if (name && version) {
        await validateProject()
    }
}

async function validateProject() {
    try {
        projectInfoLoading.value = true
        await ProjectService.getProjectSchema(mergedId.value)
        // Project exists - show error
        projectStore.projectIdExists = true
    } catch (error) {
        const axiosError = error as AxiosError;
        if (axiosError.response && axiosError.response.status === 404) {
            // Project doesn't exist - set project id and allow continuation
            projectStore.projectForm.project_id = mergedId.value
            projectStore.projectIdExists = false
        } else {
            console.error('Error fetching:', error);
            init({ message: 'Error fetching: ' + error, color: 'danger' })
        }
    } finally {
        projectInfoLoading.value = false
    }
}

// Check if a model is valid
function isModelValid(model: ResearchModel): boolean {
    const hasUnnamedAttributes = model.fields.some(f => !f.key || f.key.trim() === '')
    const hasSelectWithoutOptions = model.fields.some(f => f.type === 'select' && (!f.choices || f.choices.length === 0))

    return model.name?.length >= 3 &&
        model.fields.length > 0 &&
        !hasUnnamedAttributes &&
        !hasSelectWithoutOptions &&
        model.id_format.length > 0
}

function addModel() {
    // Create a new empty model for the form (don't add to list yet)
    const newModel: ResearchModel = {
        name: '',
        description: '',
        fields: [],
        id_format: []
    }

    // Set as selected and open sidebar in project-form-create mode
    projectStore.selectedModel = { ...newModel }
    modelStore.openModelFormSidebar('project-form-create')
}

function editModel(index: number) {
    const model = models.value[index]
    projectStore.selectedModel = { ...model }
    modelStore.openModelFormSidebar('project-form-edit', index)
}

function confirmDeleteModel(index: number) {
    const model = models.value[index]
    const modelName = model?.name || 'this model'
    
    confirm.require({
        message: `Are you sure you want to delete "${modelName}"? This action cannot be undone.`,
        header: 'Delete Model',
        icon: 'pi pi-exclamation-triangle',
        rejectClass: 'p-button-secondary p-button-outlined',
        rejectLabel: 'Cancel',
        acceptLabel: 'Delete',
        acceptClass: 'p-button-danger',
        accept: () => {
            projectStore.deleteModel(index)
            init({ color: 'success', message: `Model "${modelName}" deleted successfully` })
        }
    })
}

// Watch for when selectedModel is cleared externally (e.g., form submission)
watch(() => projectStore.selectedModel, (newVal, oldVal) => {
    if (newVal === undefined && oldVal && modelStore.showModelFormSidebar) {
        // After form submission, close sidebar
        modelStore.closeModelFormSidebar()
    }
})

// Watch for model deletion to close sidebar if editing deleted model
watch(() => projectStore.projectForm.models, (newModels, oldModels) => {
    if (modelStore.editingModelIndex !== null && modelStore.editingModelIndex >= newModels.length) {
        modelStore.closeModelFormSidebar()
    }
}, { deep: true })

onMounted(() => {
    validate() // validate the form to avoid errors when the form is mounted
})

async function submitProject() {
    // Validate project information
    if (!validate() || projectStore.projectIdExists || !projectStore.projectForm.project_id) {
        init({ color: 'danger', message: 'Please fill all the required fields and ensure the project name/version combination is unique' })
        return
    }

    // Validate models
    const modelNames = projectStore.projectForm.models.map(({ name }: { name: string }) => name)
    if (!modelNames.length) {
        init({ color: 'danger', message: 'Please add at least one model to continue' })
        return
    }

    isLoading.value = true
    try {
        const { data } = await AuthService.createResearchProject(projectStore.projectForm)
        init({ color: 'success', message: data })
        projectStore.resetProjectForm()
        router.push({ name: 'projects' })
    } catch (error) {
        const axiosError = error as AxiosError
        if (axiosError.response && axiosError.response.data) {
            if (Array.isArray(axiosError.response.data)) {
                axiosError.response.data.forEach((d: string) => {
                    init({ color: 'danger', message: d })
                })
            } else {
                init({ color: 'danger', message: axiosError.response.data as string })
            }
        }
        else {
            init({ color: 'danger', message: 'Unexpected Error' })
            console.error(error)
        }
    } finally {
        isLoading.value = false
    }
}
</script>

<style scoped>
.project-form-page {
    width: min(1000px, 100%);
    margin: 0 auto;
}

.models-form-container {
    position: relative;
    width: 100%;
}

.model-card {
    transition: all 0.2s ease;
    cursor: pointer;
}

.model-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.model-card.border-success {
    border-color: var(--p-success-color) !important;
}

.model-card.border-danger {
    border-color: var(--p-danger-color) !important;
}

.custom-card {
    background: white;
    border-radius: 1rem;
}

.custom-card-content {
    padding: 1.5rem;
}

/* Alert Transition */
.alert-fade-enter-active,
.alert-fade-leave-active {
    transition: all 0.3s ease;
}

.alert-fade-enter-from {
    opacity: 0;
    transform: translateY(-10px);
}

.alert-fade-leave-to {
    opacity: 0;
    transform: translateY(-10px);
}
</style>
