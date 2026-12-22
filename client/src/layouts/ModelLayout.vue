<template>
    <div class="min-h-[calc(100vh-64px)] w-full">
        <!-- Loading State -->
        <div v-if="projectStore.isLoading" class="flex min-h-[60vh] items-center justify-center">
            <ProgressSpinner />
        </div>

        <!-- Dashboard Content -->
        <div v-else class="space-y-6">
            <!-- Model Header Section -->
            <div class="pb-6 border-b border-slate-200">
                <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-3 flex-wrap">
                            <h1 class="text-3xl font-bold text-slate-900 truncate">
                                {{ modelName }}
                            </h1>
                            <Chip 
                                :label="isArchived ? 'Archived' : 'Active'" 
                                :severity="isArchived ? 'warning' : 'success'" 
                                size="small"
                                class="flex-shrink-0"
                            />
                            <span class="text-sm font-medium text-slate-500 flex-shrink-0">
                                <i class="pi pi-list mr-1"></i>{{ fields.length }} attribute{{ fields.length !== 1 ? 's' : '' }}
                            </span>
                        </div>
                        <p class="text-sm text-slate-600 mt-1.5 line-clamp-2">
                            {{ model?.description || 'Model details and data management' }}
                        </p>
                        <div class="flex items-center gap-2 mt-2 flex-wrap">
                            <Chip 
                                v-if="model?.reference_model"
                                severity="info" 
                                size="small"
                                class="flex-shrink-0"
                            >
                                <i class="pi pi-arrow-left mr-1" style="font-size: 0.75rem;"></i>
                                References: {{ model.reference_model }}
                            </Chip>
                        </div>
                    </div>
                    <div class="flex items-center gap-2 flex-shrink-0">
                        <Button
                            v-if="role === 'admin' || role === 'project_manager'"
                            icon="pi pi-pencil"
                            severity="primary"
                            label="Edit"
                            @click="handleEdit"
                            :disabled="isArchived"
                            outlined
                            size="small"
                        />
                        <Button
                            v-if="role === 'admin' || role === 'project_manager'"
                            icon="pi pi-trash"
                            severity="danger"
                            label="Delete"
                            @click="modelStore.showDeleteConfirmation = !modelStore.showDeleteConfirmation"
                            :disabled="isArchived"
                            outlined
                            size="small"
                        />
                    </div>
                </div>
            </div>
            <!-- Navigation Tabs -->
            <div class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div class="flex items-center gap-3 border-b border-slate-200 px-6 py-4">
                    <i class="pi pi-bars text-2xl text-primary-500"></i>
                    <h2 class="text-xl font-semibold text-slate-900">Navigation</h2>
                </div>
                <div class="px-6 py-4">
                    <div class="flex flex-wrap gap-3">
                        <router-link
                            v-for="opt in options"
                            :key="opt.value"
                            :to="{ name: opt.value, params: { projectId, modelName } }"
                            class="inline-flex items-center px-4 py-2.5 md:px-5 md:py-3 rounded-lg no-underline transition-all duration-200 border-2 font-medium text-sm md:text-base"
                            :class="viewValue === opt.value 
                                ? 'bg-blue-600 border-blue-600 text-white shadow-md hover:bg-blue-700 hover:border-blue-700' 
                                : 'text-slate-700 bg-slate-50 border-transparent hover:bg-slate-100 hover:border-slate-300 hover:text-slate-900'"
                        >
                            <i :class="`pi ${getIconForView(opt.value)} mr-2 text-sm ${viewValue === opt.value ? 'text-white' : 'text-slate-600'}`"></i>
                            <span>{{ capitalize(opt.value) }}</span>
                            <Chip 
                                v-if="opt.count !== undefined && opt.count > 0"
                                size="small"
                                class="ml-2"
                                :class="{ 
                                    '[&_.p-chip]:!bg-white/20 [&_.p-chip]:!text-white': viewValue === opt.value,
                                    '[&_.p-chip]:!bg-slate-200 [&_.p-chip]:!text-slate-700': viewValue !== opt.value
                                }"
                                :label="String(opt.count)"
                            />
                        </router-link>
                    </div>
                </div>
            </div>

            <!-- Content Area -->
            <router-view :key="route.fullPath"></router-view>
        </div>

        <!-- Modals -->
        <ModelDeleteModal :project-id="projectId" :model-name="modelName" />
        <ModelFormSidebar />
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, defineAsyncComponent, onMounted } from 'vue';
import { useModelStore } from '../stores/model-store';
import { useProjectStore } from '../stores/project-store';
import { useToast } from '../services/primevue/toast';
import { ResearchModel, ModelFormMode } from '../data/types';
import AuthService from '../services/clients/AuthService';
import { catchError } from '../composables/toastMessages';
import { useRoute, useRouter } from 'vue-router';
import { useGlobalStore } from '../stores/global-store';
import Button from 'primevue/button';
import Chip from 'primevue/chip';
import OverlayPanel from 'primevue/overlaypanel';
import Card from 'primevue/card';
import Divider from 'primevue/divider';
import ProgressSpinner from 'primevue/progressspinner';
import StatCard from '../components/layout/StatCard.vue';
import ModelFormSidebar from '../components/ModelFormSidebar.vue';
import { getPrimeIcon } from '../services/primevue/icon-mapping';

// Lazy load modal - only load when needed
const ModelDeleteModal = defineAsyncComponent(() => import('../components/modals/ModelDeleteModal.vue'));

const gStore = useGlobalStore()
const role = computed(() => gStore.user.role)

type ViewType = 'details' | 'records' | 'protocols' | 'images'
type Opt = { value: ViewType, count?: number }

const props = defineProps<{
    projectId: string,
    modelName: string,
}>()

// editMode is no longer needed - mode is managed by modelStore

const route = useRoute()
const viewValue = computed(() => route.name?.toString() || 'details')

const modelStore = useModelStore()
const projectStore = useProjectStore()
const isArchived = computed(() => projectStore.isArchived)
const models = computed(() => projectStore.models)
const totalRecords = computed(() => modelStore.records)
const totalProtocols = computed(() => modelStore.protocols)
const totalImages = computed(() => modelStore.images)
const model = computed(() => modelStore.currentModel || undefined)
const fields = computed(() => modelStore.filters)
const idFormat = computed(() => modelStore.idFormat)

const editOverlay = ref()

onMounted(async () => {
    await projectStore.getProjectSchema(props.projectId)
    await projectStore.getProjectStatus(props.projectId)
})

watch(() => props.modelName, async () => {
    if (models.value.length > 0) {
        modelStore.setModel(models.value, props.modelName)
        await modelStore.getStats(props.projectId, props.modelName)
    }
}, { immediate: true })

watch(() => models.value, async () => {
    if (models.value.length > 0 && props.modelName) {
        modelStore.setModel(models.value, props.modelName)
        await modelStore.getStats(props.projectId, props.modelName)
    }
}, { deep: true })

async function handleEdit() {
    // Set the model in the store and determine mode based on records
    const currentModel = models.value.find(m => m.name === props.modelName)
    if (currentModel) {
        projectStore.selectedModel = { ...currentModel }
        
        // Fetch stats to determine if model has records
        await modelStore.getStats(props.projectId, props.modelName)
        
        // Determine mode: if no records, use override mode (allows full editing without warnings)
        // If has records, default to controlled mode (user can toggle to override)
        const mode: ModelFormMode = (modelStore.records > 0 || modelStore.protocols > 0 || modelStore.images > 0)
            ? 'standalone-edit-controlled'
            : 'standalone-edit-override' // No records = full editing without warnings
        
        modelStore.openModelFormSidebar(mode)
    }
}

function handleClone() {
    editOverlay.value?.hide()
    
    // Clone creates a new model, so use standalone-create mode
    const currentModel = models.value.find(m => m.name === props.modelName)
    if (currentModel) {
        const clonedModel: ResearchModel = {
            name: `${currentModel.name}_copy`,
            description: currentModel.description || '',
            fields: [...currentModel.fields],
            id_format: [...currentModel.id_format],
            reference_model: currentModel.reference_model,
            inherit_reference_id: currentModel.inherit_reference_id || false
        }
        projectStore.selectedModel = { ...clonedModel }
        modelStore.openModelFormSidebar('standalone-create')
    }
}

const options = computed(() => {
    const opts: Opt[] = []
    opts.push({ value: 'details' })
    opts.push({ count: totalRecords.value, value: 'records' })
    opts.push({ count: totalProtocols.value, value: 'protocols' })
    opts.push({ count: totalImages.value, value: 'images' })
    return opts
})

function getIconForView(view: ViewType): string {
    const icons: Record<ViewType, string> = {
        details: 'pi-info-circle',
        records: 'pi-database',
        protocols: 'pi-file',
        images: 'pi-image'
    }
    return icons[view] || 'pi-circle'
}

function capitalize(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1)
}
</script>

