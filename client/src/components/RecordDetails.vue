<template>
    <div v-if="recordEntries.length" class="w-full flex flex-col gap-6">
        <!-- System Information Section -->
        <div class="flex flex-col gap-4">
            <div class="flex items-center gap-2 pb-2 border-b border-slate-200">
                <i class="pi pi-info-circle text-base text-blue-500"></i>
                <h3 class="text-base font-semibold text-slate-900">System Information</h3>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div v-for="dEntry in defaultEntries" :key="dEntry.label" 
                     class="flex items-center gap-3 p-3 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors">
                    <i :class="dEntry.icon" class="text-base flex-shrink-0" :style="`color: var(--p-${getIconColor(dEntry.label)}-color);`"></i>
                    <div class="flex-1 min-w-0">
                        <div class="text-xs font-medium text-slate-500 capitalize mb-1">
                            {{ formatLabel(dEntry.label) }}
                        </div>
                        <div class="text-sm font-medium text-slate-900">
                            {{ dEntry.value }}
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Attributes Section -->
        <div class="flex flex-col gap-4 pt-4 border-t border-slate-200">
            <div class="flex items-center justify-between pb-2 border-b border-slate-200">
                <div class="flex items-center gap-2">
                    <i class="pi pi-tags text-base text-green-500"></i>
                    <h3 class="text-base font-semibold text-slate-900">Attributes</h3>
                </div>
                <Chip size="small" severity="primary" outlined>
                    {{ attributes.length }} field{{ attributes.length !== 1 ? 's' : '' }}
                </Chip>
            </div>
            <dl class="grid grid-cols-1 gap-0 divide-y divide-slate-100">
                <div v-for="attr in attributes" :key="attr.key" 
                     class="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 py-4 first:pt-0 hover:bg-slate-50 -mx-1 px-1 rounded transition-colors">
                    <dt class="flex items-start gap-2 text-sm font-medium text-slate-600 capitalize">
                        <div class="flex items-center gap-2 flex-1 min-w-0">
                            <i :class="attr.icon" class="text-xs flex-shrink-0 mt-0.5" :style="`color: var(--p-${getAttributeIconColor(attr.type)}-color);`"></i>
                            <span class="truncate">{{ attr.key }}</span>
                        </div>
                        <div class="flex items-center gap-1.5 flex-shrink-0">
                            <Badge 
                                v-if="attr.isIdField" 
                                severity="warning" 
                                value="ID"
                                class="text-[0.625rem] px-1.5 py-0"
                            />
                        </div>
                    </dt>
                    <dd class="sm:col-span-2 flex items-center min-w-0">
                        <template v-if="Array.isArray(attr.value)">
                            <div class="flex flex-wrap gap-1.5">
                                <span v-for="(val, idx) in attr.value" 
                                      :key="idx"
                                      class="text-sm text-slate-900 font-normal">
                                    {{ val }}<span v-if="idx < attr.value.length - 1">, </span>
                                </span>
                            </div>
                        </template>
                        <template v-else>
                            <span class="text-sm text-slate-900 font-normal break-words">{{ attr.value || '—' }}</span>
                        </template>
                    </dd>
                </div>
            </dl>
        </div>
    </div>
    <div v-else class="flex items-center justify-center p-12 text-slate-500">
        <div class="text-center">
            <i class="pi pi-info-circle text-4xl mb-3 text-slate-400"></i>
            <p class="text-sm">No record data available</p>
        </div>
    </div>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import { useRecordStore } from '../stores/record-store';
import { ResearchFilter, ResearchModel } from '../data/types';
import { formatDate } from '../composables/formatDate';
import Chip from 'primevue/chip';
import Badge from 'primevue/badge';

const props = defineProps<{
    referenceModel?: ResearchModel | null
    fields: ResearchFilter[]
    idFields: string[]
}>()

const recordStore = useRecordStore()
const recordEntries = computed(() => Object.entries(recordStore.record ?? {}))
const recordId = computed(() => recordStore.record?.item_id)
const iconMap: Record<string, string> = {
    project_id: 'pi pi-sitemap',
    model_name: 'pi pi-box',
    created: 'pi pi-calendar',
    created_by: 'pi pi-user',
    reference_id: 'pi pi-external-link'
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
        const icon = type === 'select' ? 'pi pi-tag' : type === 'date' ? 'pi pi-calendar' : type === 'number' ? 'pi pi-hashtag' : 'pi pi-pencil'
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



function getAttributeIconColor(type: string): string {
    const colorMap: Record<string, string> = {
        'select': 'success',
        'date': 'info',
        'number': 'warning',
        'text': 'primary'
    }
    return colorMap[type] || 'primary'
}

</script>

