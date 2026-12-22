<template>
    <tr ref="recordForm">
        <td class="layout va-gutter-3" v-if="refModel" colspan="1">
            <ReferenceSelect :model-name="modelName" :project-id="projectId" />
        </td>
        <td v-for="field in fields" :key="field.key" class="layout va-gutter-3" colspan="1">
            <component :is="resolveComponent(field)" v-model="recordStore.recordForm[field.key]"
                :options="field.choices" :placeholder="field.key" :multiple="field.multi"
                :class="{ 'p-invalid': !isFieldValid(field) }"
                :field="field"
                @update:model-value="(v: any) => recordStore.recordForm[field.key] = v">
            </component>
            <small v-if="!isFieldValid(field)" class="p-error">{{ getFieldError(field) }}</small>
        </td>
        <td class="layout va-gutter-3" colspan="1">
            <div class="button-group">
                <Button :loading="isLoading" outlined @click="handleSubmit" severity="success" icon="pi pi-save">
                </Button>
                <Button outlined @click="handleFormReset" severity="secondary" icon="pi pi-times">
                </Button>
            </div>
        </td>
    </tr>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useModelStore } from '../../stores/model-store';
import { useRecordStore } from '../../stores/record-store';
import AuthService from '../../services/clients/AuthService';
import { useToast } from '../../services/primevue/toast';
import { useForm } from '../../services/primevue/form';
import { AxiosError } from 'axios';
import ReferenceSelect from '../inputs/ReferenceSelect.vue';
import { catchError } from '../../composables/toastMessages';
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
const emit = defineEmits(['submit:success']);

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
        const { data } = await AuthService.createRecord(props.projectId, props.modelName, Object.fromEntries(filteredEntries))
        init({ message: 'Record correctly created', color: 'success' })

        success = true
    } catch (err) {
        success = false
        const axiosError = err as AxiosError
        catchError(axiosError)
    }
    finally {

        if (!success) return
        emit('submit:success')
    }
}

</script>

<style scoped>
.button-group {
    display: flex;
    gap: 0.5rem;
    align-items: center;
}
</style>