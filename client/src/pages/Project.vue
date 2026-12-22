<template>
    <div class="min-h-[calc(100vh-64px)] w-full">
        <!-- Loading State -->
        <div v-if="projectStore.isLoading" class="flex min-h-[60vh] items-center justify-center">
            <ProgressSpinner />
        </div>

        <!-- Dashboard Content -->
        <div v-else class="space-y-6">
            <!-- Project Header Section -->
            <div class="pb-6 border-b border-slate-200">
                <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-3 flex-wrap">
                            <h1 class="text-3xl font-bold text-slate-900 truncate">
                                {{ projectName }}
                            </h1>
                            <Chip 
                                :label="isArchived ? 'Archived' : 'Active'" 
                                :severity="isArchived ? 'warning' : 'success'" 
                                size="small"
                                class="flex-shrink-0"
                            />
                            <span class="text-sm font-medium text-slate-500 flex-shrink-0">v{{ projectVersion }}</span>
                        </div>
                        <p class="text-sm text-slate-600 mt-1.5 line-clamp-2">
                            {{ projectDescription || 'Project overview and model management' }}
                        </p>
                    </div>
                    <div class="flex items-center gap-2 flex-shrink-0">
                        <Button
                            v-if="role === 'admin' || role === 'project_manager'"
                            :icon="isArchived ? 'pi pi-unlock' : 'pi pi-lock'"
                            :severity="isArchived ? 'success' : 'warning'"
                            :label="isArchived ? 'Unarchive' : 'Archive'"
                            @click="handleArchiveClick"
                            outlined
                            size="small"
                        />
                        <Button
                            v-if="role === 'admin' || role === 'project_manager'"
                            icon="pi pi-plus"
                            severity="success"
                            label="New Model"
                            @click="handleNewModelClick"
                            :disabled="isArchived"
                            size="small"
                        />
                    </div>
                </div>
            </div>

            <!-- Quick Stats -->
            <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    icon="fa-cube"
                    :value="mappedModels.length"
                    label="Models"
                    color="primary"
                />
                <StatCard
                    icon="fa-database"
                    :value="totalRecords"
                    label="Total Records"
                    color="success"
                />
                <StatCard
                    icon="fa-file-text"
                    :value="totalProtocols"
                    label="Protocols"
                    color="warning"
                />
                <StatCard
                    icon="fa-image"
                    :value="totalImages"
                    label="Images"
                    color="info"
                />
            </div>

            <!-- Main Content Grid -->
            <div class="grid gap-6 lg:grid-cols-[1fr_2fr]">
                <!-- Left Column: Model List -->
                <div class="min-w-0">
                    <div class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div class="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                            <div class="flex items-center gap-3">
                                <i class="pi pi-list text-2xl text-primary-500"></i>
                                <h2 class="text-xl font-semibold text-slate-900">Models</h2>
                            </div>
                            <Button
                                v-if="role === 'admin' || role === 'project_manager'"
                                icon="pi pi-plus"
                                text
                                size="small"
                                label="Create"
                                @click="handleNewModelClick"
                                :disabled="isArchived"
                            />
                        </div>
                        <div class="space-y-6 px-6 py-6">
                            <!-- Models List -->
                            <div v-if="mappedModels.length > 0" class="space-y-3">
                                <div
                                    v-for="model in mappedModels"
                                    :key="model.name"
                                    @click="navigateToModel(model.name)"
                                    class="group cursor-pointer rounded-xl border border-slate-200 bg-slate-50/80 p-5 transition-all hover:-translate-y-1 hover:border-primary-400 hover:shadow-lg"
                                >
                                    <div class="flex items-start justify-between">
                                        <div class="flex items-center gap-3">
                                            <div class="flex h-12 w-12 items-center justify-center rounded-lg bg-primary-100">
                                                <i class="pi pi-cube text-primary-600"></i>
                                            </div>
                                            <div>
                                                <h3 class="font-semibold text-slate-900 transition-colors group-hover:text-primary-600">
                                                    {{ model.name }}
                                                </h3>
                                                <div class="flex items-center gap-3 mt-1 text-xs text-slate-500">
                                                    <span><i class="pi pi-database mr-1"></i>{{ model.counts }} records</span>
                                                    <span v-if="model.refModel"><i class="pi pi-link mr-1"></i>{{ model.refModel }}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <i class="pi pi-chevron-right text-slate-400"></i>
                                    </div>
                                </div>
                            </div>

                            <!-- Empty State -->
                            <div v-else class="flex flex-col items-center justify-center gap-4 py-12 text-center">
                                <div class="flex h-20 w-20 items-center justify-center rounded-full bg-slate-100">
                                    <i class="pi pi-cube text-3xl text-slate-400"></i>
                                </div>
                                <h3 class="text-lg font-semibold text-slate-900">No models yet</h3>
                                <p class="text-slate-600">
                                    {{ (role === 'admin' || role === 'project_manager') ? 'Get started by creating your first model' : 'No models available in this project' }}
                                </p>
                                <Button
                                    v-if="role === 'admin' || role === 'project_manager'"
                                    icon="pi pi-plus"
                                    severity="success"
                                    label="Create Model"
                                    @click="handleNewModelClick"
                                    :disabled="isArchived"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Right Column: Sankey Diagram and Audit Logs -->
                <div class="flex flex-col gap-6">
                    <!-- Sankey Diagram -->
                    <div v-if="mappedModels.length > 0" class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div class="flex items-center gap-3 border-b border-slate-200 px-6 py-4">
                            <i class="pi pi-sitemap text-2xl text-primary-500"></i>
                            <h2 class="text-xl font-semibold text-slate-900">Model Relationships</h2>
                        </div>
                        <div class="px-6 py-6">
                            <div class="graph-container">
                                <ModelSankeyDiagram 
                                    :models="mappedModels" 
                                    :project-id="projectId"
                                    @node-click="navigateToModel"
                                />
                            </div>
                        </div>
                    </div>

                    <!-- Audit Logs -->
                    <div class="rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div class="flex items-center gap-3 border-b border-slate-200 px-6 py-4">
                            <i class="pi pi-history text-2xl text-primary-500"></i>
                            <h2 class="text-xl font-semibold text-slate-900">Recent Activity</h2>
                        </div>
                        <div class="px-6 py-6">
                            <div v-if="auditStore.loading" class="flex justify-center py-8">
                                <ProgressSpinner size="small" />
                            </div>
                            <div v-else-if="auditStore.auditLogs.length === 0" class="flex flex-col items-center gap-2 py-8 text-center text-slate-500">
                                <i class="pi pi-inbox text-3xl"></i>
                                <p class="text-sm">No recent activity</p>
                            </div>
                            <div v-else class="space-y-3">
                                <div
                                    v-for="log in auditStore.auditLogs"
                                    :key="log.id"
                                    class="flex items-start gap-3 rounded-lg bg-slate-50 p-3 transition hover:bg-slate-100"
                                >
                                    <div class="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200"
                                        :class="getActionColorClass(log.action)">
                                        <i :class="getActionIcon(log.action)" class="text-sm"></i>
                                    </div>
                                    <div class="flex-1 min-w-0">
                                        <div class="flex items-center gap-2 mb-1">
                                            <p class="text-sm font-medium text-slate-900">{{ log.user }}</p>
                                            <Chip :label="log.action" size="small" :severity="getActionSeverity(log.action)" />
                                        </div>
                                        <p class="text-xs text-slate-500 mb-1">
                                            {{ log.document_type }}: <span class="font-mono">{{ log.document_id }}</span>
                                        </p>
                                        <p class="text-xs text-slate-500">
                                            {{ formatTimeAgo(log.timestamp.$date) }}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Modals -->
        <ArchiveProjectModal :archive="!isArchived" :project-id="projectId" />
        <ModelFormSidebar />
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useProjectStore } from '../stores/project-store';
import { useGlobalStore } from '../stores/global-store';
import { useAuditStore } from '../stores/audit-store';
import { useModelStore } from '../stores/model-store';
import { ResearchModel } from '../data/types';
import ArchiveProjectModal from '../components/modals/ArchiveProjectModal.vue';
import ModelSankeyDiagram from '../components/charts/ModelSankeyDiagram.vue';
import ModelFormSidebar from '../components/ModelFormSidebar.vue';
import { catchError } from '../composables/toastMessages';
import StatsService from '../services/clients/StatsService';
import StatCard from '../components/layout/StatCard.vue';
import Button from 'primevue/button';
import Chip from 'primevue/chip';
import ProgressSpinner from 'primevue/progressspinner';

const props = defineProps<{
    projectId: string
}>();

const router = useRouter();
const queryField = 'model_name';
const globalStore = useGlobalStore();
const projectStore = useProjectStore();
const auditStore = useAuditStore();
const modelStore = useModelStore();
const role = computed(() => globalStore.user.role);
const mappedModels = computed(() => projectStore.mappedModels);
const isArchived = computed(() => projectStore.isArchived);
const projectName = computed(() => projectStore.schema?.name || props.projectId);
const projectVersion = computed(() => projectStore.schema?.version || '');
const projectDescription = computed(() => projectStore.schema?.description || '');

const modelStats = ref<Record<string, { protocols: number, images: number, isLoading: boolean }>>({});

const totalRecords = computed(() => {
    return mappedModels.value.reduce((sum: number, model: { name: string; refModel: string | undefined; counts: number }) => sum + model.counts, 0);
});

const totalProtocols = computed(() => {
    const statsArray = Object.values(modelStats.value) as Array<{ protocols: number, images: number, isLoading: boolean }>;
    return statsArray.reduce((sum, stats) => {
        return sum + (stats.protocols || 0);
    }, 0);
});

const totalImages = computed(() => {
    const statsArray = Object.values(modelStats.value) as Array<{ protocols: number, images: number, isLoading: boolean }>;
    return statsArray.reduce((sum, stats) => {
        return sum + (stats.images || 0);
    }, 0);
});

function navigateToModel(modelName: string) {
    router.push({ name: 'details', params: { projectId: props.projectId, modelName } });
}

function handleNewModelClick() {
    // Create new model directly via API (standalone-create mode)
    const newModel: ResearchModel = {
        name: '',
        description: '',
        fields: [],
        id_format: []
    }
    projectStore.selectedModel = { ...newModel }
    modelStore.openModelFormSidebar('standalone-create')
}

function handleArchiveClick() {
    projectStore.showArchiveModal = true;
}

function getActionColorClass(action: string): string {
    const colors: Record<string, string> = {
        create: 'bg-green-100 text-green-600',
        update: 'bg-yellow-100 text-yellow-600',
        delete: 'bg-red-100 text-red-600',
        archive: 'bg-blue-100 text-blue-600',
        unarchive: 'bg-blue-100 text-blue-600',
        clone: 'bg-purple-100 text-purple-600',
        upload: 'bg-green-100 text-green-600',
        download: 'bg-blue-100 text-blue-600'
    };
    return colors[action] || 'bg-slate-100 text-slate-600';
}

function getActionIcon(action: string): string {
    const icons: Record<string, string> = {
        create: 'pi pi-plus',
        update: 'pi pi-pencil',
        delete: 'pi pi-trash',
        archive: 'pi pi-archive',
        unarchive: 'pi pi-box',
        clone: 'pi pi-copy',
        upload: 'pi pi-upload',
        download: 'pi pi-download'
    };
    return icons[action] || 'pi pi-info-circle';
}

function getActionSeverity(action: string): 'success' | 'warning' | 'danger' | 'info' | 'secondary' {
    const severities: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'secondary'> = {
        create: 'success',
        update: 'warning',
        delete: 'danger',
        archive: 'info',
        unarchive: 'info',
        clone: 'secondary',
        upload: 'success',
        download: 'info'
    };
    return severities[action] || 'secondary';
}

function formatTimeAgo(dateString: string): string {
    if (!dateString) return 'N/A'
    const now = new Date()
    const then = new Date(dateString)
    const diffInSeconds = Math.floor((now.getTime() - then.getTime()) / 1000)
    
    if (diffInSeconds < 60) return 'Just now'
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`
    return `${Math.floor(diffInSeconds / 86400)}d ago`
}

onMounted(async () => {
    await projectStore.getProjectSchema(props.projectId);
    await globalStore.lookupData();
    await projectStore.getProjectStats(props.projectId);
    await projectStore.getProjectStatus(props.projectId);
    await globalStore.getRecordStats(queryField, { project_id: props.projectId });

    // Fetch audit logs for the project
    await auditStore.fetchAuditLogs({
        projectId: props.projectId,
        limit: 10,
        offset: 0,
        sortOrder: 'desc'
    });

    // Fetch stats for each model
    for (const model of mappedModels.value) {
        modelStats.value[model.name] = { protocols: 0, images: 0, isLoading: true };
        try {
            const { data } = await StatsService.getModelStats(props.projectId, model.name);
            modelStats.value[model.name] = {
                protocols: data.protocols || 0,
                images: data.images || 0,
                isLoading: false
            };
        } catch (error) {
            catchError(error);
            modelStats.value[model.name].isLoading = false;
        }
    }
});
</script>

<style scoped>
.graph-container {
    width: 100%;
    height: 500px;
    min-height: 500px;
}
</style>