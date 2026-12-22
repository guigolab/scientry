<template>
    <div class="rounded-2xl border border-slate-200 bg-white shadow-sm p-4" style="width: 100%; max-width: 100%;">
        <DataTable 
            :value="virtualRecords" 
            scrollable
            scrollHeight="600px"
            tableStyle="min-width: 50rem"
            :virtualScrollerOptions="{
                lazy: true,
                onLazyLoad: loadRecordsLazy,
                itemSize: 50,
                delay: 200,
                loading: false,
                showLoader: false,
                numToleratedItems: 5
            }"
            resizableColumns
            columnResizeMode="fit"
            stripedRows
            :class="{ 'edit-mode-active': editMode }"
            removableSort
            @sort="onSort"
        >
            <template #header>
                <div class="flex flex-col gap-3 mb-4" style="width: 100%; max-width: 100%;">
                    <div class="flex justify-between items-center gap-3">
                        <div class="flex items-center gap-2 flex-wrap flex-1">
                            <Button 
                                type="button" 
                                icon="pi pi-plus" 
                                label="Add Filter" 
                                outlined 
                                severity="primary"
                                size="small"
                                @click="toggleFilterPanel"
                            />
                            <OverlayPanel ref="filterPanel" :dismissable="true" style="width: 24rem;">
                                <div class="flex flex-col gap-4">
                                    <h3 class="text-lg font-semibold text-slate-900 mb-2">Add Filter</h3>
                                    
                                    <!-- Field Selector -->
                                    <div class="flex flex-col gap-2">
                                        <label class="text-sm font-semibold text-slate-700">Field</label>
                                        <Dropdown 
                                            v-model="selectedFilterField"
                                            :options="availableFields"
                                            optionLabel="label"
                                            optionValue="key"
                                            placeholder="Select field to filter"
                                            class="w-full"
                                            @change="onFieldSelected"
                                        />
                                    </div>
                                    
                                    <!-- Filter UI based on selected field type -->
                                    <div v-if="selectedFilterField" class="flex flex-col gap-4">
                                        <!-- Text Field Filter -->
                                        <div v-if="selectedFieldType === 'text'" class="flex flex-col gap-2">
                                            <label class="text-sm font-semibold text-slate-700">Filter Rule</label>
                                            <Dropdown 
                                                v-model="textFilterRule"
                                                :options="textFilterRules"
                                                optionLabel="label"
                                                optionValue="value"
                                                placeholder="Select filter rule"
                                                class="w-full"
                                            />
                                            <label class="text-sm font-semibold text-slate-700 mt-2">Value</label>
                                            <InputText 
                                                v-model="textFilterValue"
                                                placeholder="Enter filter value"
                                                class="w-full"
                                            />
                                        </div>
                                        
                                        <!-- Select Field Filter -->
                                        <div v-if="selectedFieldType === 'select'" class="flex flex-col gap-2">
                                            <label class="text-sm font-semibold text-slate-700">Select Values</label>
                                            <div class="flex flex-col gap-2 max-h-64 overflow-y-auto border border-slate-200 rounded p-2">
                                                <div v-for="choice in selectedFieldChoices" :key="choice" class="flex items-center gap-2">
                                                    <input 
                                                        type="checkbox" 
                                                        :id="`choice-${choice}`"
                                                        :value="choice"
                                                        v-model="selectFilterValues"
                                                        class="rounded border-slate-300"
                                                    />
                                                    <label :for="`choice-${choice}`" class="text-sm text-slate-700 cursor-pointer">
                                                        {{ choice }}
                                                    </label>
                                                </div>
                                            </div>
                                        </div>
                                        
                                        <!-- Reference ID Filter -->
                                        <div v-if="selectedFilterField === 'reference_id'" class="flex flex-col gap-2">
                                            <label class="text-sm font-semibold text-slate-700">Reference ID</label>
                                            <AutoComplete 
                                                v-model="referenceFilterValue"
                                                :suggestions="filteredRefOptions" 
                                                @complete="searchRefOptions"
                                                placeholder="Type to search reference"
                                                :dropdown="true"
                                                :force-selection="true"
                                                class="w-full"
                                                :loading="refSearchLoading"
                                                :empty-message="refEmptyMessage"
                                            />
                                        </div>
                                        
                                        <!-- Date Field Filter -->
                                        <div v-if="selectedFieldType === 'date'" class="flex flex-col gap-2">
                                            <label class="text-sm font-semibold text-slate-700">Date Range</label>
                                            <Calendar 
                                                v-model="dateFilterRange"
                                                selectionMode="range"
                                                dateFormat="yy-mm-dd"
                                                :showIcon="true"
                                                placeholder="Select date range"
                                                class="w-full"
                                            />
                                        </div>
                                        
                                        <!-- Number Field Filter -->
                                        <div v-if="selectedFieldType === 'number'" class="flex flex-col gap-2">
                                            <label class="text-sm font-semibold text-slate-700">Filter Rule</label>
                                            <Dropdown 
                                                v-model="numberFilterRule"
                                                :options="numberFilterRules"
                                                optionLabel="label"
                                                optionValue="value"
                                                placeholder="Select filter rule"
                                                class="w-full"
                                            />
                                            <label class="text-sm font-semibold text-slate-700 mt-2">Value</label>
                                            <InputNumber 
                                                v-model="numberFilterValue"
                                                placeholder="Enter number"
                                                class="w-full"
                                            />
                                        </div>
                                        
                                        <!-- Action Buttons -->
                                        <div class="flex justify-end gap-2 pt-2 border-t border-slate-200">
                                            <Button 
                                                label="Cancel" 
                                                size="small"
                                                severity="secondary"
                                                outlined
                                                @click="closeFilterPanel"
                                            />
                                            <Button 
                                                label="Apply" 
                                                size="small"
                                                severity="primary"
                                                @click="applyCustomFilter"
                                                :disabled="!isFilterValid"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </OverlayPanel>
                            
                            <Button 
                                type="button" 
                                icon="pi pi-filter-slash" 
                                label="Clear Filters" 
                                outlined 
                                severity="secondary"
                                size="small"
                                @click="clearFilters"
                                :disabled="activeFiltersCount === 0"
                            />
                            <template v-for="chip in activeFilterChips" :key="chip.key">
                                <Chip 
                                    :label="chip.label" 
                                    removable 
                                    @remove="removeFilter(chip.key)"
                                    severity="info"
                                    size="small"
                                />
                            </template>
                        </div>
                        <IconField class="w-64" style="max-width: 16rem; flex-shrink: 0;">
                            <InputIcon>
                                <i class="pi pi-search" />
                            </InputIcon>
                            <InputText 
                                v-model="globalSearchValue"
                                placeholder="Keyword Search" 
                                @input="onGlobalSearch"
                            />
                        </IconField>
                    </div>
                </div>
            </template>
            <!-- Reference ID Column -->
            <Column 
                v-if="refModel" 
                field="reference_id" 
                :header="refModel.name"
                sortable
                style="height: 50px"
                frozen
            >
                <template #header></template>

                <template #body="{ data }">
                    <Button
                        v-if="data && data.reference_id"
                        text
                        size="small"
                        class="text-blue-600 font-medium hover:text-blue-700 hover:underline transition-all"
                        @click="recordStore.viewRelatedRecord(projectId, refModel?.name, data.reference_id)"
                    >
                        <i class="pi pi-link mr-1 text-sm"></i>
                        {{ data.reference_id }}
                    </Button>
                </template>
            </Column>

            <!-- Dynamic Field Columns -->
            <Column 
                v-for="field in queryFilters" 
                :key="field.key" 
                :field="field.key"
                :header="field.key"
                sortable
                :dataType="getDataType(field.type)"
                style="height: 50px"
                :frozen="field.isIdField"
            >
                <template #header>
                    <div v-if="field.isIdField" class="flex items-center gap-2">
                        <Badge  value="ID" severity="warning" size="small" />
                    </div>
                </template>
                <template #body="{ data }">
                    <RecordInputCell 
                        v-if="data && editableColumns.find(col => col.key === field.key)"
                        :edit-mode="editMode" 
                        :item="editableColumns.find(col => col.key === field.key)!" 
                        :value="data[field.key]" 
                        :row="data" 
                        :project-id="projectId"
                        :model-name="modelName" 
                    />
                    <span v-else-if="data">{{ data[field.key] }}</span>
                </template>
            </Column>

            <!-- Created Column -->
            <Column v-if="hasCreatedField" field="created" header="Created" style="min-width: 10rem; height: 50px">
                <template #body="{ data }">
                    <span v-if="data && data.created" class="text-xs text-slate-500 font-mono">{{ formatDate(new Date(data.created.$date)) }}</span>
                </template>
            </Column>

            <!-- Actions Column -->
            <Column v-if="isAuthorized" field="actions" header="" style="min-width: 8rem; height: 50px">

                <template #body="{ data }">
                    <div v-if="data" class="flex items-center justify-end gap-1">
                        <Button
                            text
                            size="small"
                            icon="pi pi-eye"
                            @click="recordStore.viewRecord(data)"
                            v-tooltip="'View details'"
                            class="min-w-auto px-2 py-1"
                        />
                        <Button
                            v-if="deleteEnabled && canDelete"
                            text
                            size="small"
                            icon="pi pi-trash"
                            severity="danger"
                            @click="recordStore.triggerDelete(projectId, modelName, data)"
                            title="Delete record"
                            class="min-w-auto px-2 py-1"
                        />
                    </div>
                </template>
            </Column>
        </DataTable>
    </div>
</template>
<script setup lang="ts">
import { computed, onMounted, watch, ref, nextTick } from 'vue';
import { numberDateQueryOperators } from '../../data/types';
import { useGlobalStore } from '../../stores/global-store';
import { useModelStore } from '../../stores/model-store';
import { useProjectStore } from '../../stores/project-store';
import { useRecordStore } from '../../stores/record-store';
import RecordInputCell from '../cells/RecordInputCell.vue';
import { formatDate } from '../../composables/formatDate';
import { FilterMatchMode, FilterOperator } from '@primevue/core/api';
import Button from 'primevue/button';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import InputText from 'primevue/inputtext';
import InputNumber from 'primevue/inputnumber';
import Calendar from 'primevue/calendar';
import Dropdown from 'primevue/dropdown';
import Badge from 'primevue/badge';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import AutoComplete from 'primevue/autocomplete';
import Chip from 'primevue/chip';
import OverlayPanel from 'primevue/overlaypanel';
import Skeleton from 'primevue/skeleton';

const props = defineProps<{
    projectId: string,
    modelName: string,
    editMode: boolean
}>()

const globalStore = useGlobalStore()
const recordStore = useRecordStore()
const projectStore = useProjectStore()
const modelStore = useModelStore()
const role = computed(() => globalStore.user.role)
const deleteEnabled = computed(() => props.editMode && !projectStore.isArchived)
const canDelete = computed(() => role.value === 'admin' || role.value === 'project_manager' || role.value === 'data_manager')
const refIdOptions = computed(() => recordStore.refRecords)
const records = computed(() => recordStore.records)
const totalRecords = computed(() => recordStore.total)

// Virtual scrolling state
const virtualRecords = ref<any[]>([])
const lazyLoading = ref(false)
let loadLazyTimeout: ReturnType<typeof setTimeout> | null = null

// Track which ranges have been loaded to avoid unnecessary fetches
const loadedRanges = ref<Array<{ first: number; last: number }>>([])

// Check if a range is already loaded
function isRangeLoaded(first: number, last: number): boolean {
    return loadedRanges.value.some(range => 
        first >= range.first && last <= range.last
    )
}

// Check if any record has created field
const hasCreatedField = computed(() => {
    return records.value.some(r => r && r.created) || virtualRecords.value.some(r => r && r.created)
})

// Lazy load records for virtual scrolling
const loadRecordsLazy = async (event: { first: number; last: number }) => {
    const { first, last } = event
    
    // Check if this range is already loaded
    if (isRangeLoaded(first, last)) {
        return
    }
    
    // Check if we're already loading
    if (lazyLoading.value) {
        return
    }
    
    // Clear any pending timeout
    if (loadLazyTimeout) {
        clearTimeout(loadLazyTimeout)
    }
    
    // Debounce to prevent too frequent calls
    loadLazyTimeout = setTimeout(async () => {
        try {
            lazyLoading.value = true
            
            const limit = last - first
            
            // Update pagination in store
            recordStore.pagination.offset = first
            recordStore.pagination.limit = limit
            
            // Fetch records from backend
            await recordStore.fetchRecords(props.projectId, props.modelName)
            
            // Update virtual records array size if total changed (but preserve existing data)
            if (totalRecords.value > 0) {
                if (virtualRecords.value.length !== totalRecords.value) {
                    if (totalRecords.value > virtualRecords.value.length) {
                        // Extend array if total is larger (preserve existing data)
                        const currentLength = virtualRecords.value.length
                        virtualRecords.value = [...virtualRecords.value, ...Array.from({ length: totalRecords.value - currentLength })]
                    } else if (totalRecords.value < virtualRecords.value.length) {
                        // Trim array if total is smaller
                        virtualRecords.value = virtualRecords.value.slice(0, totalRecords.value)
                    }
                }
            }
            
            // Update virtual records array with fetched data (preserve existing data)
            const _virtualRecords = [...virtualRecords.value]
            const loadedRecords = recordStore.records
            
            // Only update the specific range that was loaded
            loadedRecords.forEach((record, index) => {
                const position = first + index
                if (position < _virtualRecords.length && record) {
                    _virtualRecords[position] = record
                }
            })
            
            virtualRecords.value = _virtualRecords
            
            // Mark this range as loaded
            loadedRanges.value.push({ first, last })
            
            // Clean up old ranges that are no longer needed (keep last 10 ranges)
            if (loadedRanges.value.length > 10) {
                loadedRanges.value = loadedRanges.value.slice(-10)
            }
        } catch (error) {
            console.error('Error loading records:', error)
        } finally {
            lazyLoading.value = false
        }
    }, 150)
}

// Watch for total changes to update virtual records array size
watch(() => totalRecords.value, (newTotal, oldTotal) => {
    if (newTotal && newTotal > 0) {
        if (newTotal !== oldTotal) {
            // Only resize if total actually changed
            if (newTotal > virtualRecords.value.length) {
                // Extend array if total increased (preserve existing data)
                const currentLength = virtualRecords.value.length
                virtualRecords.value = [...virtualRecords.value, ...Array.from({ length: newTotal - currentLength })]
            } else if (newTotal < virtualRecords.value.length) {
                // Trim array if total decreased (e.g., after filtering)
                virtualRecords.value = virtualRecords.value.slice(0, newTotal)
                // Clear loaded ranges that are now out of bounds
                loadedRanges.value = loadedRanges.value.filter(range => range.last <= newTotal)
            }
        }
    } else if (newTotal === 0) {
        // Only clear if total is actually 0
        virtualRecords.value = []
        loadedRanges.value = []
    }
})

onMounted(async () => {
    if (refModel.value) {
        await recordStore.fetchRefRecords(props.projectId, props.modelName)
    }
    // Initialize virtual records array with empty placeholders based on estimated total
    // This prevents the table from resizing when data loads
    virtualRecords.value = Array.from({ length: 100 })
    // Load initial records
    await loadRecordsLazy({ first: 0, last: 100 })
})

// Reference filter search state
const filteredRefOptions = ref<string[]>([])
const refSearchLoading = ref(false)
const REF_PAGE_SIZE = 20
const refSearchQuery = ref('')

// Load reference options with pagination and search
const loadRefOptions = (query: string = '') => {
    const allOptions = refIdOptions.value
    
    if (!allOptions || allOptions.length === 0) {
        return []
    }
    
    // Filter by query if provided
    let filtered = allOptions
    if (query && query.trim()) {
        const queryLower = query.toLowerCase().trim()
        filtered = allOptions.filter(opt => 
            opt && opt.toLowerCase().includes(queryLower)
        )
    }
    
    // Limit to first 20 items for performance (user can refine search)
    return filtered.slice(0, REF_PAGE_SIZE)
}

// Search reference options with debouncing
let searchTimeout: ReturnType<typeof setTimeout> | null = null
function searchRefOptions(event: any) {
    const query = event.query || ''
    refSearchQuery.value = query
    refSearchLoading.value = true
    
    // Clear previous timeout
    if (searchTimeout) {
        clearTimeout(searchTimeout)
    }
    
    // Debounce search to avoid excessive filtering
    searchTimeout = setTimeout(() => {
        filteredRefOptions.value = loadRefOptions(query)
        refSearchLoading.value = false
        
        // Show message if results are limited
        if (refIdOptions.value.length > REF_PAGE_SIZE && !query) {
            // AutoComplete will show empty message if needed
        }
    }, 150)
}

// Initialize reference options when component mounts or refRecords change
watch(() => refIdOptions.value, () => {
    if (refIdOptions.value.length > 0) {
        filteredRefOptions.value = loadRefOptions('')
    } else {
        filteredRefOptions.value = []
    }
}, { immediate: true })

// Active filter chips
const activeFilterChips = computed(() => {
    const chips: Array<{ key: string; label: string }> = []
    
    Object.entries(activeFilters.value).forEach(([key, filter]) => {
        if (!filter || !filter.value) return
        
        const field = fields.value.find(f => f.key === key)
        let label = ''
        
        if (key === 'reference_id') {
            label = `${refModel.value?.name || 'Reference'}: ${filter.value}`
        } else if (field) {
            if (field.type === 'text') {
                const ruleLabel = textFilterRules.find(r => r.value === filter.operator)?.label || filter.operator
                label = `${field.key} ${ruleLabel}: "${filter.value}"`
            } else if (field.type === 'select') {
                const displayValue = Array.isArray(filter.value) ? filter.value.join(', ') : filter.value
                label = `${field.key}: ${displayValue}`
            } else if (field.type === 'number') {
                const ruleLabel = numberFilterRules.find(r => r.value === filter.operator)?.label || filter.operator
                label = `${field.key} ${ruleLabel}: ${filter.value}`
            } else if (field.type === 'date') {
                if (filter.operator === 'range' && filter.value.gte && filter.value.lte) {
                    const startDate = formatDate(new Date(filter.value.gte))
                    const endDate = formatDate(new Date(filter.value.lte))
                    label = `${field.key}: ${startDate} - ${endDate}`
                } else {
                    label = `${field.key}: ${formatDate(new Date(filter.value))}`
                }
            }
        }
        
        if (label) {
            chips.push({ key, label })
        }
    })
    
    return chips
})

const activeFiltersCount = computed(() => activeFilterChips.value.length)

const refEmptyMessage = computed(() => {
    if (refSearchQuery.value) {
        return 'No references found matching your search'
    }
    if (refIdOptions.value.length > REF_PAGE_SIZE) {
        return `Type to search (${refIdOptions.value.length} total)`
    }
    return 'No references found'
})

// Remove a specific filter
function removeFilter(key: string) {
    delete activeFilters.value[key]
    applyFiltersToBackend()
}
const isAuthorized = computed(() => globalStore.user.role !== 'researcher')
const fields = computed(() => modelStore.filters)
const idFormat = computed(() => modelStore.idFormat)
const mappedKeys = computed(() => fields.value.map(({ key, type }) => ({ key, label: key, type })))
const refModel = computed(() => modelStore.refModel)

const editableColumns = computed(() => fields.value.filter(({ key }) => !idFormat.value.includes(key)))

const queryFilters = computed(() =>
    fields.value?.map(({ key, type, choices }) => {
        const isIdField = idFormat.value.includes(key)
        return { key, type, choices, isIdField };
    })
);

// Custom filter system state
const activeFilters = ref<Record<string, any>>({})
const filterPanel = ref<InstanceType<typeof OverlayPanel> | null>(null)
const selectedFilterField = ref<string | null>(null)
const textFilterRule = ref<string>('contains')
const textFilterValue = ref<string>('')
const selectFilterValues = ref<string[]>([])
const referenceFilterValue = ref<string | null>(null)
const dateFilterRange = ref<Date[] | null>(null)
const numberFilterRule = ref<string>('exact')
const numberFilterValue = ref<number | null>(null)
const globalSearchValue = ref<string>('')
let globalSearchTimeout: ReturnType<typeof setTimeout> | null = null

// Available fields for filtering (including reference_id if exists)
const availableFields = computed(() => {
    const fieldList = fields.value.map(f => ({
        key: f.key,
        label: f.key,
        type: f.type,
        choices: f.choices
    }))
    if (refModel.value) {
        fieldList.push({
            key: 'reference_id',
            label: `${refModel.value.name} (Reference ID)`,
            type: 'text' as const, // Using 'text' type for reference_id filter
            choices: []
        })
    }
    return fieldList
})

// Get selected field type
const selectedFieldType = computed(() => {
    if (!selectedFilterField.value) return null
    if (selectedFilterField.value === 'reference_id') return 'reference'
    const field = fields.value.find(f => f.key === selectedFilterField.value)
    return field?.type || null
})

// Get selected field choices
const selectedFieldChoices = computed(() => {
    if (!selectedFilterField.value || selectedFilterField.value === 'reference_id') return []
    const field = fields.value.find(f => f.key === selectedFilterField.value)
    return field?.choices || []
})

// Filter rules for text fields
const textFilterRules = [
    { label: 'Contains', value: 'contains' },
    { label: 'Starts with', value: 'startswith' },
    { label: 'Ends with', value: 'endswith' },
    { label: 'Equals', value: 'exact' }
]

// Filter rules for number fields
const numberFilterRules = [
    { label: 'Equals', value: 'exact' },
    { label: 'Greater than', value: 'gt' },
    { label: 'Greater than or equal', value: 'gte' },
    { label: 'Less than', value: 'lt' },
    { label: 'Less than or equal', value: 'lte' }
]

// Check if current filter is valid
const isFilterValid = computed(() => {
    if (!selectedFilterField.value) return false
    
    if (selectedFieldType.value === 'text') {
        return !!textFilterValue.value
    } else if (selectedFieldType.value === 'select') {
        return selectFilterValues.value.length > 0
    } else if (selectedFilterField.value === 'reference_id') {
        return !!referenceFilterValue.value
    } else if (selectedFieldType.value === 'date') {
        return dateFilterRange.value && dateFilterRange.value.length === 2
    } else if (selectedFieldType.value === 'number') {
        return numberFilterValue.value !== null && numberFilterValue.value !== undefined
    }
    return false
})

// Toggle filter panel
function toggleFilterPanel(event: Event) {
    filterPanel.value?.toggle(event)
}

// Close filter panel
function closeFilterPanel() {
    filterPanel.value?.hide()
    resetFilterForm()
}

// Reset filter form
function resetFilterForm() {
    selectedFilterField.value = null
    textFilterRule.value = 'contains'
    textFilterValue.value = ''
    selectFilterValues.value = []
    referenceFilterValue.value = null
    dateFilterRange.value = null
    numberFilterRule.value = 'exact'
    numberFilterValue.value = null
}

// Handle field selection
function onFieldSelected() {
    // Reset filter values when field changes
    textFilterValue.value = ''
    selectFilterValues.value = []
    referenceFilterValue.value = null
    dateFilterRange.value = null
    numberFilterValue.value = null
}

// Apply custom filter
async function applyCustomFilter() {
    if (!selectedFilterField.value || !isFilterValid.value) return
    
    const fieldKey = selectedFilterField.value
    
    // Build filter object based on field type
    if (selectedFieldType.value === 'text') {
        activeFilters.value[fieldKey] = {
            operator: textFilterRule.value,
            value: textFilterValue.value
        }
    } else if (selectedFieldType.value === 'select') {
        activeFilters.value[fieldKey] = {
            operator: 'in',
            value: selectFilterValues.value
        }
    } else if (fieldKey === 'reference_id') {
        activeFilters.value[fieldKey] = {
            operator: 'exact',
            value: referenceFilterValue.value
        }
    } else if (selectedFieldType.value === 'date') {
        if (dateFilterRange.value && dateFilterRange.value.length === 2) {
            activeFilters.value[fieldKey] = {
                operator: 'range',
                value: {
                    gte: dateFilterRange.value[0],
                    lte: dateFilterRange.value[1]
                }
            }
        }
    } else if (selectedFieldType.value === 'number') {
        activeFilters.value[fieldKey] = {
            operator: numberFilterRule.value,
            value: numberFilterValue.value
        }
    }
    
    // Apply filters to backend
    await applyFiltersToBackend()
    
    // Close panel and reset form
    closeFilterPanel()
}

// Apply filters to backend
async function applyFiltersToBackend() {
    // Convert activeFilters to backend format
    const searchForm: Record<string, any> = {}
    
    Object.entries(activeFilters.value).forEach(([key, filter]) => {
        if (!filter || !filter.value) return
        
        if (!searchForm[key]) {
            searchForm[key] = {}
        }
        
        if (filter.operator === 'range' && filter.value.gte && filter.value.lte) {
            searchForm[key].gte = filter.value.gte
            searchForm[key].lte = filter.value.lte
        } else if (filter.operator === 'in' && Array.isArray(filter.value)) {
            searchForm[key].in = filter.value.join(',')
        } else {
            searchForm[key][filter.operator] = filter.value
        }
    })
    
    recordStore.searchForm = searchForm
    recordStore.resetPagination()
    // Reset virtual records and loaded ranges
    virtualRecords.value = []
    loadedRanges.value = []
    // Reload initial data
    await loadRecordsLazy({ first: 0, last: 50 })
}

// Handle global search with debounce
function onGlobalSearch() {
    if (globalSearchTimeout) {
        clearTimeout(globalSearchTimeout)
    }
    
    globalSearchTimeout = setTimeout(async () => {
        const searchForm: Record<string, any> = { ...recordStore.searchForm }
        
        // Apply global search to all text fields
        if (globalSearchValue.value) {
            fields.value.forEach(field => {
                if (field.type === 'text') {
                    if (!searchForm[field.key]) {
                        searchForm[field.key] = {}
                    }
                    searchForm[field.key].contains = globalSearchValue.value
                }
            })
        } else {
            // Remove global search from all text fields if empty
            fields.value.forEach(field => {
                if (field.type === 'text' && searchForm[field.key]?.contains) {
                    delete searchForm[field.key].contains
                    if (Object.keys(searchForm[field.key]).length === 0) {
                        delete searchForm[field.key]
                    }
                }
            })
        }
        
        recordStore.searchForm = searchForm
        recordStore.resetPagination()
        // Reset virtual records and loaded ranges
        virtualRecords.value = []
        loadedRanges.value = []
        // Reload initial data
        await loadRecordsLazy({ first: 0, last: 50 })
    }, 500)
}

// Handle sorting
async function onSort(event: any) {
    if (event.sortField) {
        recordStore.sort.sort_column = event.sortField
        recordStore.sort.sort_order = event.sortOrder === 1 ? 'asc' : event.sortOrder === -1 ? 'desc' : null
    } else {
        recordStore.sort.sort_column = null
        recordStore.sort.sort_order = null
    }
    // Reset virtual records and loaded ranges
    virtualRecords.value = []
    loadedRanges.value = []
    // Reload initial data
    await loadRecordsLazy({ first: 0, last: 50 })
}

function getDataType(type: string): 'text' | 'numeric' | 'date' | undefined {
    if (type === 'number') return 'numeric'
    if (type === 'date') return 'date'
    return 'text'
}

// Clear all filters
function clearFilters() {
    activeFilters.value = {}
    globalSearchValue.value = ''
    applyFiltersToBackend()
}

</script>

<style scoped>
/* Ensure DataTable doesn't overflow viewport */
:deep(.p-datatable) {
  width: 100%;
  max-width: 100%;
}

:deep(.p-datatable-wrapper) {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
}

:deep(.p-datatable-table) {
  width: auto;
  min-width: 100%;
}

/* Edit Mode Indicators - minimal custom styling only for edit mode */
.edit-mode-active :deep(tbody td) {
    cursor: text;
}

.edit-mode-active :deep(.editable-cell) {
    position: relative;
    transition: all 0.2s ease;
}

.edit-mode-active :deep(.editable-cell:hover) {
    background: rgba(34, 197, 94, 0.08);
    box-shadow: inset 0 0 0 1px rgba(34, 197, 94, 0.3);
}
</style>