<template>
    <div class="w-full relative">
        <form :key="modelName" ref="uploadForm" class="flex flex-col gap-6">
            <!-- Loading Overlay -->
            <div v-if="isLoading" class="absolute inset-0 flex flex-col items-center justify-center bg-white/90 rounded-lg z-10 gap-4">
                <ProgressSpinner />
                <div class="flex flex-col items-center gap-2 w-full px-8">
                    <div class="text-sm font-medium text-slate-700">Uploading file...</div>
                    <div class="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                        <div 
                            class="bg-blue-500 h-2 rounded-full transition-all duration-300"
                            :style="{ width: `${uploadProgress}%` }"
                        ></div>
                    </div>
                    <div class="text-xs text-slate-500">{{ uploadProgress }}%</div>
                </div>
            </div>

            <div :class="{ 'opacity-50 pointer-events-none': isLoading }">
                <!-- TSV File Upload -->
                <div class="flex gap-4 mb-4">

                    <div class="flex flex-col gap-2">
                        <label class="text-sm font-semibold text-slate-700">TSV File</label>
                        <FileUpload mode="basic" :auto="false" accept=".tsv"
                            :chooseLabel="tsv ? 'Change TSV file' : 'Upload TSV file'" @select="handleFileSelect"
                            class="w-full" />
                        <small class="text-xs text-slate-500 mt-0.5">Drag a TSV file here to map its columns to the
                            model field</small>
                    </div>

                    <!-- Import Behaviour -->
                    <div class="flex flex-col gap-2">
                        <label for="behaviour" class="text-sm font-semibold text-slate-700">Import Behaviour</label>
                        <Dropdown id="behaviour" placeholder="Select the behaviour model" v-model="behaviour"
                            :options="['SKIP', 'UPDATE']" class="w-full" />
                        <small class="text-xs text-slate-500 mt-0.5">Select how existing records should be handled
                            during TSV import: SKIP to ignore them, or UPDATE to overwrite them with new data.</small>
                    </div>
                </div>

                <!-- Auto-Assign Button -->
                <div v-if="tsv" class="flex flex-col gap-6">
                    <Button class="w-full shadow-sm" @click="assignColumns" label="Auto-Assign Matching Fields" outlined
                        severity="primary" />

                    <!-- Field Mapping -->
                    <div class="flex flex-col gap-4">
                        <div v-for="mappedField in mappedFields" :key="mappedField.field"
                            class="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <!-- Model Field -->
                            <div class="flex flex-col gap-2">
                                <label class="text-sm font-semibold text-slate-700">Model Field</label>
                                <div class="relative w-full">
                                    <InputText :model-value="mappedField.field" readonly class="w-full pr-20" />
                                    <Chip v-if="mappedField.required" :label="'required'"
                                        :severity="mappedField.column ? 'success' : 'danger'" size="small"
                                        class="absolute right-2 top-1/2 -translate-y-1/2" />
                                </div>
                                <small class="text-xs text-slate-500 mt-0.5">The field name of the model, can not be
                                    edited</small>
                            </div>

                            <!-- TSV Column -->
                            <div class="flex flex-col gap-2">
                                <label class="text-sm font-semibold text-slate-700">TSV Column</label>
                                <AutoComplete v-model="mappedField.column" :suggestions="filteredOptions"
                                    @complete="searchOptions" :dropdown="true" placeholder="Select TSV column"
                                    :class="{ 'p-invalid': mappedField.required && !mappedField.column }" class="w-full"
                                    optionLabel="text"
                                    @item-select="(event) => { mappedField.column = event.value.text }" />
                                <small v-if="mappedField.required && !mappedField.column"
                                    class="text-xs text-red-500 mt-0.5">This field is required</small>
                                <small v-else class="text-xs text-slate-500 mt-0.5">The incoming TSV column to map
                                    against the field name</small>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Reference Model Section -->
                <div v-if="refModel" class="flex flex-col gap-4 pt-4 border-t border-slate-200">
                    <div class="flex flex-col gap-2">
                        <h2 class="text-lg font-semibold text-slate-900">Reference Model Id fields</h2>
                        <p class="text-sm text-slate-600">
                            Select the list of columns that maps to the reference model id field:
                            {{ refModel.id_format.join('_') }}. The selection order matters!
                        </p>
                    </div>
                    <div class="flex flex-col gap-2">
                        <label class="text-sm font-semibold text-slate-700">Reference Model Columns</label>
                        <MultiSelect placeholder="Reference models columns" :options="options"
                            v-model="referencModelFields" optionLabel="text" optionValue="text"
                            :class="{ 'p-invalid': !isReferenceValid }" class="w-full" display="chip" />
                        <small v-if="!isReferenceValid" class="text-xs text-red-500 mt-0.5">Select at least one
                            field</small>
                        <small v-else class="text-xs text-slate-500 mt-0.5">Choose the columns that combined point to
                            the reference model record. The selection order matters!</small>
                    </div>
                </div>
            </div>
        </form>

        <!-- Footer Actions -->
        <div class="flex justify-end gap-3 pt-6 mt-2 border-t border-slate-200">
            <Button outlined severity="secondary" label="Cancel" icon="pi pi-times" @click="closeSidebar"
                class="shadow-sm" />
            <Button :loading="isLoading" @click="submit" label="Submit" icon="pi pi-check" class="shadow-sm" />
        </div>
    </div>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { readTsvHeader } from '../composables/tsvUtils'
import { useForm } from '../services/primevue/form';
import { useToast } from '../services/primevue/toast';
import AuthService from '../services/clients/AuthService';
import { AxiosError } from 'axios';
import { ResearchModel } from '../data/types';
import { useRecordStore } from '../stores/record-store';
import { useModelStore } from '../stores/model-store';
import FileUpload from 'primevue/fileupload';
import Dropdown from 'primevue/dropdown';
import InputText from 'primevue/inputtext';
import AutoComplete from 'primevue/autocomplete';
import MultiSelect from 'primevue/multiselect';
import Chip from 'primevue/chip';
import ProgressSpinner from 'primevue/progressspinner';
import Button from 'primevue/button';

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
const uploadProgress = ref(0)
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

// Reset form when sidebar closes
watch(() => recordStore.showTSVImportModal, (isOpen) => {
    if (!isOpen) {
        tsv.value = undefined
        referencModelFields.value = []
        mappedFields.value = []
        tsvColumns.value = []
        behaviour.value = 'SKIP'
        uploadProgress.value = 0
    }
})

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

function closeSidebar() {
    recordStore.showTSVImportModal = false
}

const isReferenceValid = computed(() => {
    return !props.refModel || (referencModelFields.value && referencModelFields.value.length > 0)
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
        uploadProgress.value = 0
        const { data } = await AuthService.uploadTSV(
            props.projectId, 
            props.modelName, 
            formData,
            (progressEvent: any) => {
                if (progressEvent.total) {
                    uploadProgress.value = Math.round((progressEvent.loaded * 100) / progressEvent.total)
                }
            }
        )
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
        uploadProgress.value = 0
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
