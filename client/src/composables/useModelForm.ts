import { ref, watch, computed, onMounted } from 'vue';
import { useForm } from '../services/primevue/form';
import { useToast } from '../services/primevue/toast';
import { useProjectStore } from '../stores/project-store';
import { useModelStore } from '../stores/model-store';
import { ResearchModel, ModelFormMode } from '../data/types';
import ModelService from '../services/clients/ModelService';
import { useRoute } from 'vue-router';
import AuthService from '../services/clients/AuthService';

const initForm: ResearchModel = {
    name: '',
    description: '',
    fields: [],
    id_format: []
}

export function useModelForm() {
    const projectStore = useProjectStore()
    const modelStore = useModelStore()
    const { init } = useToast()
    const { formRef, validate } = useForm()

    const route = useRoute()
    
    // Form mode from store
    const formMode = computed(() => modelStore.formMode)
    
    // Determine context based on mode
    const isProjectForm = computed(() => 
        formMode.value === 'project-form-create' || formMode.value === 'project-form-edit'
    )
    
    const isStandalone = computed(() => 
        formMode.value === 'standalone-create' || 
        formMode.value === 'standalone-edit-controlled' || 
        formMode.value === 'standalone-edit-override'
    )
    
    const isEditMode = computed(() => 
        formMode.value === 'project-form-edit' || 
        formMode.value === 'standalone-edit-controlled' || 
        formMode.value === 'standalone-edit-override'
    )
    
    // Controlled mode only applies when there's data linked - if no records, treat as override mode
    const isControlledMode = computed(() => 
        formMode.value === 'standalone-edit-controlled' && hasDataLinked.value
    )
    const isOverrideMode = computed(() => 
        formMode.value === 'standalone-edit-override' || 
        (formMode.value === 'standalone-edit-controlled' && !hasDataLinked.value)
    )
    
    const hasDataLinked = computed(() => modelStore.records > 0 || modelStore.protocols > 0 || modelStore.images > 0)
    
    // Get model data from store
    const incomingModel = computed(() => projectStore.selectedModel)
    
    // Get the appropriate models list based on mode
    const models = computed(() => {
        if (isProjectForm.value) {
            return projectStore.projectForm.models
        }
        return projectStore.models
    })
    
    // Get existing models (excluding the current one being edited)
    const existingModels = computed(() => models.value.filter(m => m.name !== incomingModel.value?.name))
    
    // Get all model names for validation (including current model if editing)
    const allModelNames = computed(() => models.value.map(m => m.name))
    
    const projectId = computed(() => {
        if (isProjectForm.value) {
            return projectStore.projectForm.project_id
        }
        return route.params.projectId as string
    })

    // Form state
    const modelForm = ref<ResearchModel>({ ...initForm })
    const sourceModel = computed(() => existingModels.value.find(m => m.name === modelForm.value.reference_model))
    // Validation checks
    const hasUnnamedAttributes = computed(() => {
        return modelForm.value.fields.some(f => !f.key || f.key.trim() === '')
    })

    const hasSelectWithoutOptions = computed(() => {
        return modelForm.value.fields.some(f => f.type === 'select' && (!f.choices || f.choices.length === 0))
    })

    const onlyTextAttributes = computed(() => modelForm.value.fields.every(f => f.type === 'text'))

    // Check if model name already exists (excluding current model if editing)
    const isModelNameUnique = computed(() => {
        const modelName = modelForm.value.name
        if (!modelName || modelName.length < 3) return true // Will be caught by other validation
        
        // If editing, exclude the original name from the check
        const originalName = incomingModel.value?.name
        const namesToCheck = originalName 
            ? allModelNames.value.filter(name => name !== originalName)
            : allModelNames.value
        
        return !namesToCheck.includes(modelName)
    })
    
    const isFormValid = computed(() => {
        return modelForm.value.name?.length >= 3 &&
            modelForm.value.fields.length > 0 &&
            !hasUnnamedAttributes.value &&
            !hasSelectWithoutOptions.value &&
            modelForm.value.id_format.length > 0 &&
            isModelNameUnique.value
    })

    // Dependency tracking
    const relatedModelRecordsCounts = ref<Record<string, number>>({})
    const dependencies = computed(() => {
        return Object.entries(relatedModelRecordsCounts.value)
            .filter(([k, v]) => Boolean(v))
            .map(([k, v]) => {
                const columns = referencingModels.value.find(m => m.name === k)?.fields.map(({ key }) => key) ?? []
                return { key: k, value: v, columns }
            })
    })
    const referencingModels = computed(() => existingModels.value.filter(({ reference_model }) => reference_model === modelForm.value.name))
    const totalRecords = computed(() => modelStore.records)
    const totalRelatedRecords = computed(() => {
        return Object.values(relatedModelRecordsCounts.value).reduce((sum, count) => sum + count, 0)
    })

    // Clone helper
    function createClonedModel(model: ResearchModel): ResearchModel {
        return {
            name: `${model.name}_copy`,
            description: model.description || '',
            fields: [...model.fields],
            id_format: [...model.id_format],
            reference_model: model.reference_model,
            inherit_reference_id: model.inherit_reference_id || false
        }
    }

    // Load dependencies for update mode
    async function loadDependencies() {
        if (projectId.value && incomingModel.value) {
            try {
                const { data } = await ModelService.getRelatedModelsRecordCount(projectId.value, incomingModel.value.name)
                relatedModelRecordsCounts.value = { ...data }
            } catch (error) {
                console.error('Error loading dependencies:', error)
                init({ message: 'Error loading model dependencies', color: 'danger' })
            }
        }
    }

    // Initialize form data when incoming model changes
    watch([incomingModel], ([newModel]) => {
        if (!newModel) {
            modelForm.value = { ...initForm }
            return
        }

        modelForm.value = { ...newModel }
    }, { immediate: true, deep: true })

    // Load dependencies on mount for override mode
    onMounted(async () => {
        if (isOverrideMode.value && hasDataLinked.value) {
            await loadDependencies()
        }
    })
    
    // Watch for mode changes to load dependencies
    watch(() => formMode.value, async (newMode) => {
        if (newMode === 'standalone-edit-override' && hasDataLinked.value) {
            await loadDependencies()
        }
    })

    // Submit handler
    async function submit() {
        if (!validate()) {
            init({ color: 'warning', message: 'Please complete all required fields' })
            return
        }

        if (!isFormValid.value) {
            init({ color: 'warning', message: 'Please fix validation errors before submitting' })
            return
        }

        try {
            if (formMode.value === 'project-form-create') {
                // Add new model to project form
                projectStore.projectForm.models.push({ ...modelForm.value })
                init({ color: 'success', message: `Model "${modelForm.value.name}" added to project` })
            } else if (formMode.value === 'project-form-edit') {
                // Update existing model in project form
                const idx = modelStore.editingModelIndex
                if (idx !== null && idx >= 0) {
                    projectStore.projectForm.models[idx] = { ...modelForm.value }
                    init({ color: 'success', message: `Model "${modelForm.value.name}" updated` })
                }
            } else if (formMode.value === 'standalone-create') {
                // Create new model directly via API
                await AuthService.createModel(projectId.value, modelForm.value)
                init({ color: 'success', message: `Model "${modelForm.value.name}" created successfully` })
                // Refresh schema and stats
                await projectStore.getProjectSchema(projectId.value)
                await projectStore.getProjectStats(projectId.value)
            } else if (formMode.value === 'standalone-edit-controlled' || formMode.value === 'standalone-edit-override') {
                // Update existing model via API
                const originalName = incomingModel.value!.name
                const payload = {
                    ...modelForm.value,
                    override: formMode.value === 'standalone-edit-override'
                }
                await AuthService.updateModel(projectId.value, originalName, payload)
                init({ color: 'success', message: `Model "${modelForm.value.name}" updated successfully` })
                // Refresh schema and stats
                await projectStore.getProjectSchema(projectId.value)
                await projectStore.getProjectStats(projectId.value)
                await modelStore.getStats(projectId.value, modelForm.value.name)
            }
        } catch (error) {
            console.error('Error submitting model:', error)
            init({ color: 'danger', message: 'Error submitting model' })
            return
        }

        // Navigate back
        handleBack()
    }
    
    // Toggle between controlled and override mode (only for standalone edit with records)
    function toggleEditMode() {
        if (formMode.value === 'standalone-edit-controlled') {
            modelStore.setFormMode('standalone-edit-override')
            loadDependencies()
        } else if (formMode.value === 'standalone-edit-override') {
            modelStore.setFormMode('standalone-edit-controlled')
        }
    }

    // Navigation handler - just clears the selected model to go back to list
    function handleBack() {
        projectStore.selectedModel = undefined
        modelStore.closeModelFormSidebar()
    }

    return {
        // Form ref
        formRef,

        // State
        modelForm,
        incomingModel,
        existingModels,
        formMode,
        projectId,
        sourceModel,

        // Computed
        isProjectForm,
        isStandalone,
        isControlledMode,
        isOverrideMode,
        isEditMode,
        hasUnnamedAttributes,
        hasSelectWithoutOptions,
        onlyTextAttributes,
        isFormValid,
        isModelNameUnique,
        allModelNames,
        dependencies,
        totalRecords,
        totalRelatedRecords,
        hasDataLinked,

        // Methods
        submit,
        handleBack,
        loadDependencies,
        toggleEditMode
    }
}

