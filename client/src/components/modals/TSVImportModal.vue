<template>
    <Dialog 
        v-model:visible="recordStore.showTSVImportModal" 
        :modal="true"
        :closable="true"
        :dismissableMask="true"
        :style="{ width: '70rem' }"
        :breakpoints="{ '960px': '90vw', '640px': '95vw' }"
    >
        <template #header>
            <div class="modal-header-content">
                <div class="header-icon">
                    <i class="pi pi-file-import" style="font-size: 1.5rem;"></i>
                </div>
                <div class="header-text">
                    <h3 class="va-h3 mb-1">Import Records</h3>
                    <p class="va-text-secondary mb-0">Upload and map TSV file columns to model fields</p>
                </div>
            </div>
        </template>
        <div class="layout fluid va-gutter-5">
            <div class="row">
                <div class="flex lg12 md12 sm12 xs12">
                    <form :key="modelName" ref="uploadForm">
                        <div v-if="isLoading" class="loading-overlay">
                            <ProgressSpinner />
                        </div>
                        <div :class="{ 'loading-content': isLoading }">
                            <div class="row">
                                <div class="flex lg12 md12 sm12 xs12">
                                    <div class="form-field">
                                        <label class="form-label">TSV File</label>
                                        <FileUpload 
                                            mode="basic"
                                            :auto="false"
                                            accept=".tsv"
                                            :chooseLabel="tsv ? 'Change TSV file' : 'Upload TSV file'"
                                            @select="handleFileSelect"
                                            class="w-full"
                                        />
                                        <small class="form-hint">Drag a TSV file here to map its columns to the model field</small>
                                    </div>
                                </div>
                                <div class="flex lg12 md12 sm12 xs12">
                                    <div class="form-field">
                                        <label for="behaviour" class="form-label">Import Behaviour</label>
                                        <Dropdown 
                                            id="behaviour"
                                            placeholder="Select the behaviour model" 
                                            v-model="behaviour"
                                            :options="['SKIP', 'UPDATE']"
                                            class="w-full"
                                        />
                                        <small class="form-hint">Select how existing records should be handled during TSV import: SKIP to ignore them, or UPDATE to overwrite them with new data.</small>
                                    </div>
                                </div>
                            </div>
                            <div v-if="tsv" class="row">
                                <div class="flex lg12 md12 sm12 xs12">
                                    <Button class="w-full" @click="assignColumns" label="Auto-Assign Matching Fields" />
                                </div>
                                <div class="flex lg12 md12 sm12 xs12">
                                    <div v-for="mappedField in mappedFields" :key="mappedField.field" class="row align-center mb-3">
                                        <div class="flex lg6 md6 sm12 x12">
                                            <div class="form-field">
                                                <label class="form-label">Model Field</label>
                                                <span class="p-input-icon-right" style="width: 100%;">
                                                    <InputText 
                                                        :model-value="mappedField.field" 
                                                        readonly
                                                        class="w-full"
                                                    />
                                                    <Chip 
                                                        v-if="mappedField.required" 
                                                        :label="'required'"
                                                        :severity="mappedField.column ? 'success' : 'danger'"
                                                        size="small"
                                                        class="mr-2"
                                                    />
                                                </span>
                                                <small class="form-hint">The field name of the model, can not be edited</small>
                                            </div>
                                        </div>
                                        <div class="flex lg6 md6 sm12 x12">
                                            <div class="form-field">
                                                <label class="form-label">TSV Column</label>
                                                <AutoComplete 
                                                    v-model="mappedField.column"
                                                    :suggestions="filteredOptions"
                                                    @complete="searchOptions"
                                                    :dropdown="true"
                                                    placeholder="Select TSV column"
                                                    :class="{ 'p-invalid': mappedField.required && !mappedField.column }"
                                                    class="w-full"
                                                    optionLabel="text"
                                                    @item-select="(event) => { mappedField.column = event.value.text }"
                                                />
                                                <small v-if="mappedField.required && !mappedField.column" class="p-error">This field is required</small>
                                                <small v-else class="form-hint">The incoming TSV column to map against the field name</small>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div v-if="refModel" class="row">
                                <div class="flex lg12 md12 sm12 xs12">
                                    <h2 class="va-h4">Reference Model Id fields</h2>
                                    <p>Select the list of columns that maps to the refence model id field:
                                        {{
                                            refModel.id_format.join('_') }}. The
                                        selection order matters!
                                    </p>
                                </div>
                                <div class="flex lg12 md12 sm12 xs12">
                                    <div class="form-field">
                                        <label class="form-label">Reference Model Columns</label>
                                        <MultiSelect 
                                            placeholder="Reference models columns" 
                                            :options="options"
                                            v-model="referencModelFields" 
                                            optionLabel="text"
                                            optionValue="text"
                                            :class="{ 'p-invalid': !isReferenceValid }"
                                            class="w-full"
                                            display="chip"
                                        />
                                        <small v-if="!isReferenceValid" class="p-error">Select at least one field</small>
                                        <small v-else class="form-hint">Choose the columns that combined point to the reference model record. The selection order matters!</small>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </div>
        <template #footer>
            <Button :loading="isLoading" @click="submit" label="Submit" />
        </template>
    </Dialog>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';
import { readTsvHeader } from '../../composables/tsvUtils'
import { useForm } from '../../services/primevue/form';
import { useToast } from '../../services/primevue/toast';
import AuthService from '../../services/clients/AuthService';
import { AxiosError } from 'axios';
import { ResearchModel } from '../../data/types';
import { useRecordStore } from '../../stores/record-store';
import { useModelStore } from '../../stores/model-store';
import FileUpload from 'primevue/fileupload';
import Dropdown from 'primevue/dropdown';
import InputText from 'primevue/inputtext';
import AutoComplete from 'primevue/autocomplete';
import MultiSelect from 'primevue/multiselect';
import Chip from 'primevue/chip';
import ProgressSpinner from 'primevue/progressspinner';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';

const { init } = useToast()
const { formRef, validate } = useForm()
const uploadForm = formRef
const props = defineProps<{
    projectId: string
    modelName: string,
    refModel?: ResearchModel | null,
}>()

const recordStore = useRecordStore()
const modelStore = useModelStore()
const isLoading = ref(false)
const tsv = ref<undefined | File>()
const behaviour = ref('SKIP')
const referencModelFields = ref<string[]>([])

const modelFields = computed(() => modelStore.filters)

const modelFieldsKeys = computed(() => modelFields.value.map(({ key }) => key))

const mappedFields = ref<{ field: string, column: string | null, required: boolean }[]>([])

const tsvColumns = ref<string[]>([])

const options = computed(() => {
    const fields = mappedFields.value.map(({ column }) => column).filter(c => !!c)
    return tsvColumns.value.map(c => ({ text: c, disabled: fields.includes(c) }))
})

const filteredOptions = ref<Array<{ text: string; disabled?: boolean }>>([])

function searchOptions(event: any) {
    const query = event.query.toLowerCase()
    filteredOptions.value = options.value.filter(opt => 
        opt.text.toLowerCase().includes(query) && !opt.disabled
    )
}

function handleFileSelect(event: any) {
    const file = event.files[0]
    if (file) {
        tsv.value = file
        parseColumns()
    }
}

const isReferenceValid = computed(() => {
    return !refModel || (referencModelFields.value && referencModelFields.value.length > 0)
})

async function submit() {
    if (!validate() || !tsv.value) {
        init({ color: 'danger', message: 'Fill the required fields first' })
        return
    }
    const map = mappedFields.value.filter(({ column }) => !!column).map(({ field, column }) => [field, column])
    const formData = new FormData()
    formData.append('file', tsv.value)
    formData.append('map', JSON.stringify(Object.fromEntries(map)))
    formData.append('referenceFields', JSON.stringify(referencModelFields.value))
    formData.append('model', props.modelName)
    formData.append('behaviour', behaviour.value)
    let success = false
    try {
        isLoading.value = true
        const { data } = await AuthService.uploadTSV(props.projectId, props.modelName, formData)
        init({ color: 'success', message: data })
        success = true
    } catch (error) {
        const err = error as AxiosError
        success = false
        let message = err.message
        const respData = err.response?.data as any
        if (respData) {
            message = respData.message ? respData.message : respData
        }
        init({ color: 'danger', message: message, closeable: true, duration: 100000 })
    } finally {
        isLoading.value = false
        if (success) {
            recordStore.resetPagination()
            recordStore.resetSearchForm()
            await recordStore.fetchRecords(props.projectId, props.modelName)
            await modelStore.getStats(props.projectId, props.modelName)
            recordStore.showTSVImportModal = false
        }
    }
}

function initFields() {
    mappedFields.value = [
        ...modelFields.value.map(modelField => ({ field: modelField.key, column: null, required: modelField.required }))
    ]
    referencModelFields.value = []
}
//overwrite current assigned values and find potential matches
function assignColumns() {

    const matches = matchAndRemove(modelFieldsKeys.value, tsvColumns.value)
    mappedFields.value = [
        ...mappedFields.value.map(({ field, column, required }) => {
            const match = matches[field]
            if (match) {
                return { field, column: match, required }
            }
            return { field, column, required }
        })
    ]
}

async function parseColumns() {
    if (tsv.value) {
        try {
            const columns = await readTsvHeader(tsv.value)
            tsvColumns.value = [...columns]
            initFields()
        } catch (error) {
            init({ color: 'danger', message: error as string })
        }
    }
}

function matchAndRemove(listA: string[], listB: string[]): Record<string, string | null> {
    const result: Record<string, string | null> = {};
    const remainingB = new Map<string, string>(); // Stores lowercase -> original values

    // Populate map with lowercase keys for case-insensitive lookup
    for (const b of listB) {
        remainingB.set(b.toLowerCase(), b);
    }

    // Step 1: Exact matches (case-insensitive)
    for (const a of listA) {
        const aLower = a.toLowerCase();
        if (remainingB.has(aLower)) {
            result[a] = remainingB.get(aLower) || null; // Store original case value
            remainingB.delete(aLower);
        } else {
            result[a] = null; // Initialize with null in case no match is found
        }
    }

    // Step 2: Partial matches (case-insensitive)
    for (const a of listA) {
        if (result[a] === null) {
            const aLower = a.toLowerCase();
            for (const [bLower, bOriginal] of Array.from(remainingB.entries())) {
                if (bLower.includes(aLower) || aLower.includes(bLower)) {
                    result[a] = bOriginal;
                    remainingB.delete(bLower);
                    break;
                }
            }
        }
    }

    return result;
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
    background: linear-gradient(135deg, rgba(var(--va-success-rgb), 0.15) 0%, rgba(var(--va-success-rgb), 0.1) 100%);
    border-radius: 12px;
}

.header-text h3 {
    margin: 0;
}

.loading-overlay {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 255, 255, 0.8);
    z-index: 10;
    border-radius: 8px;
}

.loading-content {
    opacity: 0.5;
    pointer-events: none;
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

.form-hint {
    font-size: 0.75rem;
    color: var(--p-text-muted-color);
}

.mb-3 {
    margin-bottom: 0.75rem;
}

.mr-2 {
    margin-right: 0.5rem;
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
}
</style>
