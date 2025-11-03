<template>
    <VaModal closeable hide-default-actions fixed-layout v-model="recordStore.showReportModal">
        <template #header>
            <div class="row align-center justify-space-between">
                <div class="flex">
                    <div class="row justify-space-between align-center">
                        <div class="flex">
                            <h3 class="va-h3">
                                Export Records to TSV
                            </h3>
                        </div>
                        <div class="flex">
                            <VaIcon color="textPrimary" size="large" class="flex" name="fa-file-export" />
                        </div>
                    </div>
                    <p class="va-text-secondary">
                        Select the fields you want to include in the exported TSV file.
                        Fields from the current model and reference models are available.
                    </p>
                </div>
            </div>
        </template>
        <VaInnerLoading :loading="recordStore.isTSVLoading">
            <div class="export-modal-content">
                <!-- Compact Header with Quick Actions -->
                <div class="row align-center justify-space-between mb-3">
                    <div class="flex">
                        <p class="va-text-secondary mb-1">
                            Select fields to include in the TSV export
                        </p>
                    </div>
                    <div class="flex row" style="gap: 8px;">
                        <VaButton preset="secondary" size="small" @click="selectCurrentModelFields"
                            :disabled="isCurrentModelFullySelected">
                            <VaIcon name="fa-check" size="small" style="margin-right: 4px;" />
                            Current Only
                        </VaButton>
                        <VaButton preset="secondary" size="small" @click="selectAllFields"
                            :disabled="isAllFieldsSelected">
                            <VaIcon name="fa-check-double" size="small" style="margin-right: 4px;" />
                            All Fields
                        </VaButton>
                    </div>
                </div>

                <!-- Tabs for Models -->
                <VaTabs v-model="activeTab" grow>
                    <template #tabs>
                        <!-- Current Model Tab -->
                        <VaTab name="current">
                            <div class="tab-label">
                                <VaIcon name="fa-cube" size="small" />
                                <span>{{ props.modelName }}</span>
                                <VaChip v-if="currentModelFieldCount > 0" size="small" color="success"
                                    style="margin-left: 6px;">
                                    {{ currentModelFieldCount }}
                                </VaChip>
                            </div>
                        </VaTab>

                        <!-- Reference Model Tabs -->
                        <template v-for="refModel in referenceModels" :key="refModel?.name || ''">
                            <VaTab v-if="refModel && refModel.name" :name="refModel.name">
                                <div class="tab-label">
                                    <VaIcon name="fa-link" size="small" />
                                    <span>{{ refModel.name }}</span>
                                    <VaChip v-if="getReferenceFieldCount(refModel.name) > 0" size="small"
                                        color="success" style="margin-left: 6px;">
                                        {{ getReferenceFieldCount(refModel.name) }}
                                    </VaChip>
                                </div>
                            </VaTab>
                        </template>
                    </template>
                </VaTabs>
                <VaDivider style="margin-top:0; margin-bottom: 16px;"></VaDivider>

                <!-- Tab Content -->
                <div class="tab-content">
                    <!-- Current Model Content -->
                    <div v-if="activeTab === 'current'" class="fields-tab-content">
                        <div v-if="currentModelFields.length === 0" class="va-text-secondary"
                            style="text-align: center; padding: 20px;">
                            No fields available for this model
                        </div>
                        <div v-else class="fields-grid">
                            <div v-for="field in currentModelFields" :key="field?.key || ''" class="field-checkbox">
                                <VaCheckbox :model-value="isFieldSelected(props.modelName, field.key)"
                                    @update:model-value="toggleField(props.modelName, field.key)"
                                    :label="field?.key || ''">
                                    <template v-if="field?.description" #label>
                                        <div class="field-label">
                                            <span class="field-name">{{ field.key }}</span>
                                            <p class="field-description">{{ field.description }}</p>
                                        </div>
                                    </template>
                                </VaCheckbox>
                            </div>
                            <div v-if="props.hasReference" class="field-checkbox">
                                <VaCheckbox :model-value="isFieldSelected(props.modelName, 'reference_id')"
                                    @update:model-value="toggleField(props.modelName, 'reference_id')"
                                    label="Reference ID">
                                </VaCheckbox>
                            </div>
                        </div>
                    </div>

                    <!-- Reference Models Content -->
                    <template v-for="refModel in referenceModels" :key="refModel?.name || ''">
                        <div v-if="refModel && refModel.name && activeTab === refModel.name" class="fields-tab-content">
                            <div v-if="!refModel.fields || refModel.fields.length === 0" class="va-text-secondary"
                                style="text-align: center; padding: 20px;">
                                No fields available for this reference model
                            </div>
                            <div v-else class="fields-grid">
                                <div v-for="field in refModel.fields" :key="field?.key || ''" class="field-checkbox">
                                    <VaCheckbox :model-value="isFieldSelected(refModel.name, field.key)"
                                        @update:model-value="toggleField(refModel.name, field.key)"
                                        :label="field?.key || ''">
                                        <template v-if="field?.description" #label>
                                            <div class="field-label">
                                                <span class="field-name">{{ field.key }}</span>
                                                <p class="field-description">{{ field.description }}</p>
                                            </div>
                                        </template>
                                    </VaCheckbox>
                                </div>
                            </div>
                        </div>
                    </template>
                </div>

                <!-- Compact Summary and Options -->
                <VaDivider class="my-3" />
                <div class="row align-center justify-space-between">
                    <div class="flex">
                        <div v-if="totalSelectedFields > 0" class="summary-compact">
                            <VaIcon name="fa-list-check" color="success" size="small" style="margin-right: 6px;" />
                            <span class="va-text-secondary">
                                <strong>{{ totalSelectedFields }}</strong> field{{ totalSelectedFields !== 1 ? 's' : ''
                                }} selected
                                <span v-if="Object.keys(selectedFieldsSummary).length > 1" class="va-text-secondary">
                                    from {{ Object.keys(selectedFieldsSummary).length }} model{{
                                        Object.keys(selectedFieldsSummary).length !== 1 ? 's' : '' }}
                                </span>
                            </span>
                        </div>
                        <span v-else class="va-text-secondary">
                            No fields selected
                        </span>
                    </div>
                    <div class="flex">
                        <VaCheckbox v-model="applyFilters" size="small" label="Apply current filters">
                        </VaCheckbox>
                    </div>
                </div>
            </div>
        </VaInnerLoading>
        <template #footer>
            <div class="row justify-end">
                <VaButton :disabled="totalSelectedFields === 0" @click="downloadData">Export TSV</VaButton>
            </div>
        </template>
    </VaModal>
</template>
<style scoped>
.export-modal-content {
    max-height: 70vh;
    display: flex;
    flex-direction: column;
}


.tab-label {
    display: flex;
    align-items: center;
    gap: 6px;
}

.tab-content {
    min-height: 300px;
    max-height: 400px;
    overflow-y: auto;
    overflow-x: hidden;
    flex: 1;
}

.fields-tab-content {
    padding: 8px 0;
}

.fields-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 8px 16px;
}

.field-checkbox {
    padding: 2px 0;
}

.field-checkbox :deep(.va-checkbox) {
    margin-bottom: 0;
}

.field-label {
    display: flex;
    flex-direction: column;
}

.field-name {
    font-weight: 500;
}

.field-description {
    font-size: 0.75rem;
    color: var(--va-secondary);
    margin: 2px 0 0 0;
    line-height: 1.3;
}

.summary-compact {
    display: flex;
    align-items: center;
}

/* Responsive adjustments */
@media (max-width: 768px) {
    .fields-grid {
        grid-template-columns: 1fr;
    }
}
</style>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRecordStore } from '../../stores/record-store';
import { useModelStore } from '../../stores/model-store';
import { useProjectStore } from '../../stores/project-store';
import { ResearchModel, ResearchFilter } from '../../data/types';

const props = defineProps<{
    projectId: string,
    modelName: string,
    hasReference?: boolean
}>()

const recordStore = useRecordStore()
const modelStore = useModelStore()
const projectStore = useProjectStore()
const applyFilters = ref(true)
const activeTab = ref<string>('current')

// Track selected fields by model name - ensure reactivity
const selectedFieldsByModel = ref<Record<string, string[]>>({})

/**
 * Recursively gets all reference models in the chain starting from the given model name
 */
function getReferenceModelChain(modelName: string, visited: Set<string> = new Set()): ResearchModel[] {
    try {
        const models = projectStore.models || []
        if (!models || models.length === 0) {
            return []
        }

        const currentModel = models.find((m: ResearchModel) => m && m.name === modelName)

        if (!currentModel || visited.has(modelName)) {
            return []
        }

        visited.add(modelName)
        const chain: ResearchModel[] = []

        if (currentModel.reference_model) {
            const refModel = models.find((m: ResearchModel) => m && m.name === currentModel.reference_model)
            if (refModel && refModel.name && refModel.fields && Array.isArray(refModel.fields)) {
                chain.push(refModel)
                // Recursively get parent reference models
                chain.push(...getReferenceModelChain(refModel.name, visited))
            }
        }

        return chain.filter((model): model is ResearchModel => model !== null && model !== undefined)
    } catch (error) {
        console.error('Error getting reference model chain:', error)
        return []
    }
}

const referenceModels = computed(() => {
    try {
        return getReferenceModelChain(props.modelName) || []
    } catch (error) {
        console.error('Error computing reference models:', error)
        return []
    }
})

const currentModelFields = computed(() => {
    return modelStore.filters || []
})

// Initialize selected fields structure - only set up if not already initialized
function initializeSelectedFields() {
    try {
        // Create a new object to maintain reactivity
        const updated = { ...selectedFieldsByModel.value }
        let needsUpdate = false

        if (!updated[props.modelName]) {
            updated[props.modelName] = []
            needsUpdate = true
        }

        // Safely iterate over reference models
        const models = referenceModels.value || []
        models.forEach((refModel: ResearchModel | undefined) => {
            // Only initialize if model exists and has fields
            if (refModel && refModel.name) {
                if (!updated[refModel.name]) {
                    updated[refModel.name] = []
                    needsUpdate = true
                }
            }
        })

        // Only update if something changed
        if (needsUpdate) {
            selectedFieldsByModel.value = updated
        }
    } catch (error) {
        console.error('Error initializing selected fields:', error)
    }
}

// Initialize on mount and when reference models change
watch(referenceModels, () => {
    initializeSelectedFields()
}, { immediate: true, deep: false })

// Select all fields from current model only
function selectCurrentModelFields() {
    initializeSelectedFields()

    const updated: Record<string, string[]> = {}

    // Select all fields from current model
    const currentFields = (currentModelFields.value || []).map((f: ResearchFilter) => f.key)
    if (props.hasReference) {
        currentFields.push('reference_id')
    }
    updated[props.modelName] = [...currentFields]

    // Clear reference model selections
    const models = referenceModels.value || []
    models.forEach((refModel: ResearchModel | undefined) => {
        if (refModel && refModel.name) {
            updated[refModel.name] = []
        }
    })

    selectedFieldsByModel.value = updated
}

// Also initialize when modelName changes
watch(() => props.modelName, () => {
    initializeSelectedFields()
    // Select all current model fields by default
    selectCurrentModelFields()
}, { immediate: true })

// Initialize and select current model fields by default when modal opens
watch(() => recordStore.showReportModal, (isOpen: boolean) => {
    if (isOpen) {
        // Small delay to ensure stores are ready
        setTimeout(() => {
            initializeSelectedFields()
            selectCurrentModelFields()
        }, 100)
    }
})

// Helper function to check if a field is selected
function isFieldSelected(modelName: string, fieldKey: string): boolean {
    const fields = selectedFieldsByModel.value[modelName]
    return fields ? fields.includes(fieldKey) : false
}

// Helper function to toggle field selection
function toggleField(modelName: string, fieldKey: string) {
    // Ensure structure is initialized first
    initializeSelectedFields()

    // Create a new object with deep copies of arrays to ensure Vue reactivity
    const current = selectedFieldsByModel.value
    const updated: Record<string, string[]> = {}

    // Deep copy all existing arrays
    Object.keys(current).forEach(key => {
        updated[key] = [...(current[key] || [])]
    })

    // Ensure the model array exists
    if (!updated[modelName]) {
        updated[modelName] = []
    }

    const fields = updated[modelName]
    const index = fields.indexOf(fieldKey)

    if (index > -1) {
        // Remove field
        updated[modelName] = fields.filter((f: string) => f !== fieldKey)
    } else {
        // Add field
        updated[modelName] = [...fields, fieldKey]
    }

    // Update the entire object to trigger reactivity
    selectedFieldsByModel.value = updated
}

const currentModelFieldCount = computed(() =>
    selectedFieldsByModel.value[props.modelName]?.length || 0
)

function getReferenceFieldCount(modelName: string): number {
    return selectedFieldsByModel.value[modelName]?.length || 0
}

const totalSelectedFields = computed(() => {
    return Object.values(selectedFieldsByModel.value).reduce((sum: number, fields: string[] | unknown) => {
        const fieldArray = fields as string[] | undefined
        return sum + (fieldArray && Array.isArray(fieldArray) ? fieldArray.length : 0)
    }, 0)
})

// Computed property for summary display - filters out empty arrays
const selectedFieldsSummary = computed(() => {
    const result: Record<string, string[]> = {}
    Object.entries(selectedFieldsByModel.value).forEach(([modelName, fields]) => {
        if (fields && Array.isArray(fields) && fields.length > 0) {
            result[modelName] = [...fields] // Create a copy to ensure reactivity
        }
    })
    return result
})


// Select all fields from all models (current + reference)
function selectAllFields() {
    initializeSelectedFields()

    const updated: Record<string, string[]> = {}

    // Select all fields from current model
    const currentFields = (currentModelFields.value || []).map((f: ResearchFilter) => f.key)
    if (props.hasReference) {
        currentFields.push('reference_id')
    }
    updated[props.modelName] = [...currentFields]

    // Select all fields from reference models
    const models = referenceModels.value || []
    models.forEach((refModel: ResearchModel | undefined) => {
        if (refModel && refModel.name) {
            if (refModel.fields && Array.isArray(refModel.fields)) {
                updated[refModel.name] = [
                    ...refModel.fields.map((f: ResearchFilter) => f.key)
                ]
            } else {
                updated[refModel.name] = []
            }
        }
    })

    selectedFieldsByModel.value = updated
}

// Computed properties for button states
const isCurrentModelFullySelected = computed(() => {
    const fields = currentModelFields.value || []
    const expectedCount = fields.length + (props.hasReference ? 1 : 0)
    const selectedCount = currentModelFieldCount.value
    const models = referenceModels.value || []
    return selectedCount === expectedCount && models.every((refModel: ResearchModel | undefined) => {
        if (!refModel || !refModel.name) return true
        return (selectedFieldsByModel.value[refModel.name]?.length || 0) === 0
    })
})

const isAllFieldsSelected = computed(() => {
    const fields = currentModelFields.value || []
    const currentExpected = fields.length + (props.hasReference ? 1 : 0)
    const currentSelected = currentModelFieldCount.value

    if (currentSelected !== currentExpected) return false

    const models = referenceModels.value || []
    return models.every((refModel: ResearchModel | undefined) => {
        if (!refModel || !refModel.name) return true
        if (!refModel.fields || !Array.isArray(refModel.fields)) return true
        const expected = refModel.fields.length
        const selected = selectedFieldsByModel.value[refModel.name]?.length || 0
        return selected === expected
    })
})

/**
 * Builds the reference path from current model to target model
 * Returns: [currentModel, intermediateModel1, intermediateModel2, ..., targetModel]
 */
function buildModelPath(targetModelName: string): string[] {
    const path: string[] = []
    const models = projectStore.models || []
    
    // Start from current model
    path.push(props.modelName)
    
    // If target is the current model, return just that
    if (targetModelName === props.modelName) {
        return [props.modelName]
    }
    
    // Build path from current model to target model by following reference chain
    let currentModel = models.find((m: ResearchModel) => m && m.name === props.modelName)
    
    while (currentModel && currentModel.reference_model) {
        const refModel = models.find((m: ResearchModel) => m && m.name === currentModel?.reference_model)
        if (refModel && refModel.name) {
            path.push(refModel.name)
            if (refModel.name === targetModelName) {
                break
            }
            currentModel = refModel
        } else {
            break
        }
    }
    
    return path
}

async function downloadData() {
    const fields: string[] = []
    
    Object.entries(selectedFieldsByModel.value).forEach(([modelName, selectedFields]) => {
        const fieldArray = selectedFields as string[]
        
        if (modelName === props.modelName) {
            // Current model fields - add directly
            fieldArray.forEach((field: string) => {
                fields.push(field)
            })
        } else {
            // Reference model fields - build nested path
            const modelPath = buildModelPath(modelName)
            fieldArray.forEach((field: string) => {
                // Create path: currentModel.refModel1.refModel2.field
                const fullPath = `${modelPath.join('.')}.${field}`
                fields.push(fullPath)
            })
        }
    })
    
    await recordStore.downloadData(props.projectId, props.modelName, applyFilters.value, fields.join(','))
}
</script>