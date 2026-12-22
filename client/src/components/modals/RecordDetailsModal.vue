<template>
    <Dialog 
        v-model:visible="recordStore.showRecordDetails" 
        :modal="true"
        :closable="true"
        :dismissableMask="true"
        :style="{ width: '70rem' }"
        :breakpoints="{ '960px': '90vw', '640px': '95vw' }"
        class="record-details-modal"
    >
        <template #header>
            <div class="modal-header-content">
                <div class="header-icon">
                    <i class="pi pi-file" style="font-size: 1.5rem;"></i>
                </div>
                <div class="header-text">
                    <h3 class="va-h3 mb-1">Record Details</h3>
                    <p class="va-text-secondary mb-0">ID: {{ recordId }}</p>
                </div>
            </div>
        </template>
        <div v-if="recordEntries.length" class="modal-content layout va-gutter-5 fluid">
            <!-- System Information Card -->
            <Card class="info-section">
                <template #header>
                    <div class="section-title">
                        <i class="pi pi-info-circle" style="font-size: 0.875rem; color: var(--p-primary-color);"></i>
                        <span>System Information</span>
                    </div>
                </template>
                <template #content>
                    <div class="info-grid">
                        <div v-for="dEntry in defaultEntries" :key="dEntry.label" class="info-item">
                            <div class="info-label">
                                <i :class="getPrimeIcon(dEntry.icon)" :style="`font-size: 0.875rem; color: var(--p-${getIconColor(dEntry.label)}-color);`"></i>
                                <span>{{ formatLabel(dEntry.label) }}</span>
                            </div>
                            <div class="info-value">
                                <Chip 
                                    size="small" 
                                    :severity="getChipColor(dEntry.label)"
                                    outlined
                                >
                                    {{ dEntry.value }}
                                </Chip>
                            </div>
                        </div>
                    </div>
                </template>
            </Card>

            <!-- Attributes Card -->
            <Card class="attributes-section">
                <template #header>
                    <div class="section-title">
                        <i class="pi pi-tags" style="font-size: 0.875rem; color: var(--p-success-color);"></i>
                        <span>Attributes</span>
                        <Chip size="small" severity="primary" class="ml-2">
                            {{ attributes.length }} fields
                        </Chip>
                    </div>
                </template>
                <template #content>
                    <div class="attributes-grid">
                        <div v-for="attr in attributes" :key="attr.key" class="attribute-item">
                            <div class="attribute-header">
                                <div class="attribute-label">
                                    <i :class="getPrimeIcon(attr.icon)" :style="`font-size: 0.875rem; color: var(--p-${getAttributeIconColor(attr.type)}-color);`"></i>
                                    <span>{{ attr.key }}</span>
                                </div>
                                <div class="attribute-badges">
                                    <Badge 
                                        v-if="attr.isIdField" 
                                        severity="warning" 
                                        value="ID"
                                        class="id-badge"
                                    />
                                    <Chip 
                                        size="small" 
                                        :severity="getTypeColor(attr.type)"
                                        class="type-chip"
                                    >
                                        {{ attr.type }}
                                    </Chip>
                                </div>
                            </div>
                            <div class="attribute-value">
                                <template v-if="Array.isArray(attr.value)">
                                    <div class="value-chips">
                                        <Chip 
                                            v-for="(val, idx) in attr.value" 
                                            :key="idx"
                                            size="small"
                                            severity="primary"
                                            outlined
                                        >
                                            {{ val }}
                                        </Chip>
                                    </div>
                                </template>
                                <template v-else>
                                    <span class="single-value">{{ attr.value || '—' }}</span>
                                </template>
                            </div>
                        </div>
                    </div>
                </template>
            </Card>
        </div>
    </Dialog>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import { useRecordStore } from '../../stores/record-store';
import { ResearchFilter, ResearchModel } from '../../data/types';
import { formatDate } from '../../composables/formatDate';
import Chip from 'primevue/chip';
import Badge from 'primevue/badge';
import Dialog from 'primevue/dialog';
import Card from 'primevue/card';
import { getPrimeIcon } from '../../services/primevue/icon-mapping';

const props = defineProps<{
    referenceModel?: ResearchModel | null
    fields: ResearchFilter[]
    idFields: string[]
}>()

const recordStore = useRecordStore()
const recordEntries = computed(() => Object.entries(recordStore.record ?? {}))
const recordId = computed(() => recordStore.record?.item_id)
const iconMap = {
    project_id: 'fa-diagram-project',
    model_name: 'fa-cube',
    created: 'fa-calendar',
    created_by: 'fa-user',
    reference_id: 'fa-up-right-from-square'
}

const defaultEntries = computed(() => recordEntries.value
    .filter(([k, v]) => k in iconMap)
    .map(([k, v]: any) =>
        ({ icon: iconMap[k as keyof typeof iconMap], value: k === 'created' ? formatDate(new Date(v.$date)) : v, label: k === 'reference_id' ? `${props.referenceModel?.name} Id` : k })
    ))

const attributes = computed(() => props.fields
    .filter(({ key }) => recordEntries.value.find(([k, _]) => key === k))
    .map(({ key, type }) => {
        const entry = recordEntries.value.find(([k, _]) => k === key)
        const icon = type === 'select' ? 'fa-tag' : type === 'date' ? 'fa-calendar' : type === 'number' ? 'fa-hashtag' : 'fa-edit'
        return { value: entry?.[1], key, icon, type, isIdField: props.idFields.includes(key) }
    })
)

function formatLabel(label: string): string {
    return label.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}

function getIconColor(label: string): string {
    const colorMap: Record<string, string> = {
        'project_id': 'primary',
        'model_name': 'success',
        'created': 'info',
        'created_by': 'warning',
        'reference_id': 'secondary'
    }
    return colorMap[label] || 'primary'
}

function getChipColor(label: string): string {
    const colorMap: Record<string, string> = {
        'project_id': 'primary',
        'model_name': 'success',
        'created': 'info',
        'created_by': 'warning',
        'reference_id': 'secondary'
    }
    return colorMap[label] || 'primary'
}

function getAttributeIconColor(type: string): string {
    const colorMap: Record<string, string> = {
        'select': 'success',
        'date': 'info',
        'number': 'warning',
        'text': 'primary'
    }
    return colorMap[type] || 'primary'
}

function getTypeColor(type: string): string {
    const colorMap: Record<string, string> = {
        'select': 'success',
        'date': 'info',
        'number': 'warning',
        'text': 'primary'
    }
    return colorMap[type] || 'primary'
}

</script>
<style scoped>
/* Modal Header */
.modal-header-content {
    display: flex;
    align-items: center;
    gap: 1rem;
}

.header-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    background: linear-gradient(135deg, rgba(var(--va-primary-rgb), 0.12) 0%, rgba(var(--va-primary-rgb), 0.08) 100%);
    border-radius: 12px;
}

.header-text h3 {
    margin: 0;
}

/* Modal Content */
.modal-content {
    padding: 0;
    max-height: 60vh;
    overflow-y: auto;
}

/* Section Title */
.section-title {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 1rem;
    font-weight: 600;
}

/* Info Section */
.info-section {
    border-radius: 12px;
    box-shadow: var(--shadow-md);
    border-left: 4px solid var(--va-primary);
}

.info-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 1.25rem;
}

.info-item {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.75rem;
    background: rgba(var(--va-background-element-rgb), 0.3);
    border-radius: 8px;
    transition: all 0.3s ease;
}

.info-item:hover {
    background: rgba(var(--va-background-element-rgb), 0.5);
    transform: translateY(-2px);
    box-shadow: var(--shadow-sm);
}

.info-label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--va-text-secondary);
    text-transform: capitalize;
}

.info-value {
    display: flex;
    align-items: center;
}

/* Attributes Section */
.attributes-section {
    border-radius: 12px;
    box-shadow: var(--shadow-md);
    border-left: 4px solid var(--va-success);
}

.attributes-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 1rem;
}

.attribute-item {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1rem;
    background: rgba(var(--va-background-element-rgb), 0.3);
    border-radius: 8px;
    border: 1px solid rgba(0, 0, 0, 0.06);
    transition: all 0.3s ease;
}

.attribute-item:hover {
    border-color: rgba(var(--va-primary-rgb), 0.4);
    box-shadow: var(--shadow-sm);
    transform: translateY(-2px);
}

.attribute-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.5rem;
}

.attribute-label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--va-text-primary);
    text-transform: capitalize;
    flex: 1;
}

.attribute-badges {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.id-badge {
    font-size: 0.6875rem;
}

.type-chip {
    font-size: 0.75rem;
    text-transform: uppercase;
}

.attribute-value {
    padding-left: 1.75rem;
}

.single-value {
    font-size: 0.9375rem;
    color: var(--va-text-primary);
    font-weight: 500;
}

.value-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
}

/* Responsive */
@media (max-width: 768px) {
    .modal-header-content {
        flex-direction: column;
        align-items: flex-start;
    }

    .info-grid {
        grid-template-columns: 1fr;
        gap: 1rem;
    }

    .attributes-grid {
        grid-template-columns: 1fr;
    }

    .attribute-value {
        padding-left: 0;
    }
}

@media (max-width: 480px) {
    .header-icon {
        width: 40px;
        height: 40px;
    }

    .attribute-header {
        flex-direction: column;
        align-items: flex-start;
    }

    .attribute-badges {
        width: 100%;
        justify-content: flex-start;
    }
}
</style>