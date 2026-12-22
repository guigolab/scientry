<template>
    <div class="w-full">
        <form ref="recordForm" class="flex flex-col gap-6">
            <!-- Reference Model Field -->
            <div v-if="refModel" class="flex flex-col gap-2">
                <label class="text-sm font-semibold text-slate-700">
                    {{ refModel.name }}
                    <span v-if="isReferenceRequired" class="text-red-500 ml-1">*</span>
                </label>
                <ReferenceSelect :model-name="modelName" :project-id="projectId" />
                <small class="text-xs text-slate-500 mt-0.5">Select the reference model record</small>
            </div>

            <!-- Dynamic Fields -->
            <div v-for="field in fields" :key="field.key" class="flex flex-col gap-2">
                <label class="text-sm font-semibold text-slate-700">
                    {{ field.key }}
                    <span v-if="field.required" class="text-red-500 ml-1">*</span>
                </label>
                <component 
                    :is="resolveComponent(field)" 
                    v-model="recordStore.recordForm[field.key]"
                    :options="field.choices" 
                    :placeholder="field.key" 
                    :multiple="field.multi"
                    :class="{ 'p-invalid': !isFieldValid(field) }"
                    :field="field"
                    class="w-full"
                    @update:model-value="(v: any) => recordStore.recordForm[field.key] = v"
                />
                <small v-if="!isFieldValid(field)" class="text-xs text-red-500 mt-0.5">{{ getFieldError(field) }}</small>
                <small v-else-if="getFieldHint(field)" class="text-xs text-slate-500 mt-0.5">{{ getFieldHint(field) }}</small>
            </div>

            <!-- Action Buttons -->
            <div class="flex justify-end gap-3 pt-6 mt-2 border-t border-slate-200">
                <Button 
                    outlined
                    severity="secondary"
                    label="Cancel"
                    icon="pi pi-times"
                    @click="handleFormReset"
                    class="shadow-sm"
                />
                <Button 
                    :loading="isLoading" 
                    @click="handleSubmit" 
                    severity="success" 
                    icon="pi pi-save"
                    label="Save Record"
                    class="shadow-sm"
                />
            </div>
        </form>
    </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useModelStore } from '../stores/model-store';
import { useRecordStore } from '../stores/record-store';
import AuthService from '../services/clients/AuthService';
import { useToast } from '../services/primevue/toast';
import { useForm } from '../services/primevue/form';
import { AxiosError } from 'axios';
import ReferenceSelect from './inputs/ReferenceSelect.vue';
import { catchError } from '../composables/toastMessages';
import InputText from 'primevue/inputtext';
import InputNumber from 'primevue/inputnumber';
import Calendar from 'primevue/calendar';
import Dropdown from 'primevue/dropdown';
import MultiSelect from 'primevue/multiselect';
import Button from 'primevue/button';

const props = defineProps<{
    projectId: string,
    modelName: string,
}>()

const { formRef, validate } = useForm()
const recordForm = formRef
const { init } = useToast()

const recordStore = useRecordStore()
const modelStore = useModelStore()
const fields = computed(() => modelStore.filters)
const refModel = computed(() => modelStore.refModel)
const isLoading = ref(false)

const isReferenceRequired = computed(() => {
    // Check if reference is required based on model configuration
    return refModel.value !== null
})

/**
 * Dynamically resolves the component based on the item type.
 */
function resolveComponent(item: any) {
    switch (item.type) {
        case 'select':
            return item.multi ? MultiSelect : Dropdown;
        case 'date':
            return Calendar;
        case 'number':
            return InputNumber;
        default:
            return InputText;
    }
}

function isFieldValid(field: any): boolean {
    const value = recordStore.recordForm[field.key]
    const rules = getFieldRules(field)
    for (const rule of rules) {
        const result = rule(value)
        if (result !== true) return false
    }
    return true
}

function getFieldError(field: any): string {
    const value = recordStore.recordForm[field.key]
    const rules = getFieldRules(field)
    for (const rule of rules) {
        const result = rule(value)
        if (result !== true) return result as string
    }
    return ''
}

function getFieldHint(field: any): string {
    if (field.type === 'date') {
        return 'Date format: YYYY-MM-DD'
    }
    if (field.type === 'number') {
        return 'Enter a numeric value'
    }
    if (field.type === 'select') {
        return field.multi ? 'Select one or more options' : 'Select an option'
    }
    return ''
}

/**
 * Dynamically generates field validation rules.
 */
function getFieldRules(item: any) {
    const rules = [(v: any) => fieldRule(v, item.required, item.regex)];

    if (item.type === 'date') {
        rules.push((v: string) => isValidDate(v, item.required));
    }
    if (item.type === 'number') {
        rules.push((v: number | null) => {
            if (v === null) return true;
            return !isNaN(Number(v)) || "Value must be a valid number";
        });

        rules.push((v: number) => v === 0 || fieldRule(v, item.required, item.regex));
    }

    return rules;
}

function handleFormReset() {
    recordStore.toggleRecordForm()
    recordStore.resetForm()
}

function fieldRule(v: any, required: boolean, regex?: string) {
    if (required && !v) return 'Field is required'
    if (regex && v && !v.toString().match(regex)) return `${v} does not match ${regex}`
    return true
}

function isValidDate(input: string, required: boolean) {
    if (!required && !input) return true //skip validation if field is empty and optional

    // Strict ISO 8601 date format: YYYY-MM-DD
    const isoRegex = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
    if (!isoRegex.test(input)) return "Date should be of ISO format YYYY-MM-DD";

    // Logical date check
    const date = new Date(input);
    const isValid = !isNaN(date.getTime());

    // Check that it still matches after re-formatting (handles Feb 30, etc.)
    const [year, month, day] = input.split('-');
    const formatted = date.toISOString().substring(0, 10);
    return formatted === `${year}-${month}-${day}` && isValid ? true : "Invalid date";
}

async function handleSubmit() {
    if (!validate()) {
        init({ message: 'Fill the required fields', color: 'danger' })
        return
    }
    const filteredEntries = Object.entries(recordStore.recordForm).filter(
        ([, v]) => v === 0 || (v && !(Array.isArray(v) && v.length === 0))
    );
    let success = false
    try {
        isLoading.value = true
        const { data } = await AuthService.createRecord(props.projectId, props.modelName, Object.fromEntries(filteredEntries))
        init({ message: 'Record correctly created', color: 'success' })
        success = true
    } catch (err) {
        success = false
        const axiosError = err as AxiosError
        catchError(axiosError)
    }
    finally {
        isLoading.value = false
        if (success) {
            recordStore.resetForm()
            recordStore.toggleRecordForm()
            await recordStore.fetchRecords(props.projectId, props.modelName)
            await modelStore.getStats(props.projectId, props.modelName)
            if (refModel.value) await recordStore.fetchRefRecords(props.projectId, props.modelName)
        }
    }
}

</script>

