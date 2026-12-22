<template>
    <div class="links-page">
        <!-- Compact Action Bar (Hidden when rendered inline) -->
        <div v-if="!hideActions" class="links-action-bar">
            <!-- Left: Search -->
            <div class="action-bar-left">
                <span class="p-input-icon-left" style="width: 100%;">
                    <i class="pi pi-search" />
                    <InputText 
                        v-model="linkStore.filter"
                        @update:model-value="debouncedSearch" 
                        :placeholder="`Search ${type}...`" 
                        class="w-full search-input"
                    />
                </span>
            </div>

            <!-- Right: Actions -->
            <div class="action-bar-right">
                <Button 
                    v-if="canManage"
                    severity="primary" 
                    icon="pi pi-upload" 
                    :disabled="isArchived"
                    :to="{ name: 'link-upload', params: { projectId: projectId, modelName: modelName, type: type } }"
                    :label="`Upload ${type === 'images' ? 'Images' : 'Protocols'}`"
                />
                <Button 
                    outlined
                    icon="pi pi-download"
                    :disabled="!linkStore.links.length || loading" 
                    :loading="downloading"
                    @click="downloadAllFiles"
                    label="Download All"
                />
            </div>
        </div>

        <!-- Links Card -->
        <Card class="links-card">
            <template #content>
                <div class="content-section">
                <!-- Empty State -->
                <div v-if="!linkStore.links.length && !linkStore.filter" class="empty-state">
                    <div class="empty-state-content">
                        <div class="empty-icon">
                            <i :class="type === 'images' ? 'pi pi-image' : 'pi pi-file'" style="font-size: 4rem;"></i>
                        </div>
                        <h3 class="va-h3 mb-2">No {{ type }} yet</h3>
                        <p v-if="role === 'admin' || role === 'project_manager' || role === 'data_manager'"
                            class="va-text-secondary mb-4">
                            {{ type === 'images' ?
                                'Start adding images to your model to visualize your data.' :
                                'Add protocols to document your research methods and procedures.'
                            }}
                        </p>
                        <Button 
                            v-if="role === 'admin' || role === 'project_manager' || role === 'data_manager'"
                            severity="primary" 
                            icon="pi pi-upload" 
                            :disabled="isArchived"
                            :to="{ name: 'link-upload', params: { projectId: projectId, modelName: modelName, type: type } }"
                            :label="`Upload your first ${type === 'images' ? 'image' : 'protocol'}`"
                        />
                    </div>
                </div>

                <!-- No Results from Search -->
                <div v-else-if="!linkStore.links.length && linkStore.filter" class="empty-state">
                    <div class="empty-state-content">
                        <div class="empty-icon">
                            <i class="pi pi-search" style="font-size: 3rem; color: var(--p-secondary-color);"></i>
                        </div>
                        <h3 class="va-h3 mb-2">No results found</h3>
                        <p class="va-text-secondary mb-4">
                            No {{ type }} match your search "{{ linkStore.filter }}". Try adjusting your search terms.
                        </p>
                        <Button severity="primary" @click="clearSearch" label="Clear search" />
                    </div>
                </div>

                <!-- Links Grid -->
                <div v-else class="links-grid">
                    <div class="row row-equal">
                        <div v-for="link in linkStore.links" :key="link.name" class="flex lg4 md6 sm12 xs12">
                            <LinkDetailsCard @show="handleShow" @delete="triggerDelete" :link="link" :type="type" />
                        </div>
                    </div>
                    <!-- Infinite Scroll Trigger -->
                    <div 
                        v-if="hasMore" 
                        ref="loadMoreTrigger" 
                        class="infinite-scroll-trigger"
                    >
                        <div v-if="loading" class="loading-more">
                            <ProgressSpinner size="small" />
                            <span class="va-text-secondary">Loading more...</span>
                        </div>
                        <Button 
                            v-else
                            @click="handleLoadMore"
                            outlined
                            severity="secondary"
                            label="Load More"
                            class="load-more-btn"
                        />
                    </div>
                </div>
                </div>
            </template>
        </Card>
    </div>
    <Dialog 
        v-model:visible="showDeleteConfirmation" 
        :modal="true"
        :closable="true"
        :dismissableMask="true"
        :style="{ width: '32rem' }"
        :breakpoints="{ '960px': '75vw', '640px': '90vw' }"
    >
        <template #header>
            <div class="row align-center justify-space-between">
                <div class="flex">
                    <h3 class="va-h3">
                        Deleting {{ protocolToDelete?.name }}
                    </h3>
                </div>
            </div>
        </template>
        <Divider />
        <div class="row align-center justify-space-between">
            <div class="flex">
                <p class="va-text-danger">
                    This will permanently delete the object
                </p>
            </div>
        </div>
        <template #footer>
            <div class="row justify-space-between">
                <div class="flex">
                    <Button @click="showDeleteConfirmation = false" text label="Cancel" />
                </div>
                <div v-if="role === 'admin' || role === 'project_manager' || role === 'data_manager'" class="flex">
                    <Button @click="deleteImage" severity="danger" :loading="deleting" label="Delete" />
                </div>
            </div>
        </template>
    </Dialog>
    <Dialog 
        v-model:visible="showImage" 
        :modal="true"
        :closable="true"
        :dismissableMask="true"
        :style="{ width: '70rem' }"
        :breakpoints="{ '960px': '90vw', '640px': '95vw' }"
    >
        <div class="layout">
            <div class="row">
                <div class="flex lg12 md12 sm12 xs12">
                    <VueFilesPreview :file="imageSrc" />
                </div>
            </div>
        </div>
    </Dialog>
    <LinkFormModal :model-name="modelName" :project-id="projectId" :type="type" />
</template>
<script setup lang="ts">
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'
import ProgressSpinner from 'primevue/progressspinner'
import Dialog from 'primevue/dialog'
import Divider from 'primevue/divider'
import Card from 'primevue/card'
import { computed, ref, watch, defineAsyncComponent, onMounted, onUnmounted } from 'vue';
import { debounce } from '../composables/debounce';
import { useModelStore } from '../stores/model-store';
import { LinkType } from '../data/types';
import { useProjectStore } from '../stores/project-store';
import { useLinkStore } from '../stores/link-store';
import LinkDetailsCard from '../components/cards/LinkDetailsCard.vue';
import { catchError } from '../composables/toastMessages';
import { useGlobalStore } from '../stores/global-store';

// Lazy load heavy dependencies - only load when actually needed
const LinkFormModal = defineAsyncComponent(() => import('../components/modals/LinkFormModal.vue'));
const VueFilesPreview = defineAsyncComponent(
  () => import('vue-files-preview').then(m => ({ default: m.VueFilesPreview }))
);

const gStore = useGlobalStore()
const role = computed(() => gStore.user.role)
const canManage = computed(() => role.value === 'admin' || role.value === 'project_manager' || role.value === 'data_manager')

const props = withDefaults(defineProps<{
    projectId: string,
    modelName: string,
    type: LinkType,
    hideActions?: boolean
}>(), {
    hideActions: false
})

const linkStore = useLinkStore()
const modelStore = useModelStore()
const projectStore = useProjectStore()
const showDeleteConfirmation = ref(false)
const showImage = ref(false)
const imageSrc = ref<File | undefined>(undefined)
const extension = ref('')
const protocolToDelete = ref<Record<string, any> | null>(null)
const loading = ref(false)
const downloading = ref(false)
const deleting = ref(false)
const loadMoreTrigger = ref<HTMLElement | null>(null)

const total = computed(() => linkStore.total)
const isArchived = computed(() => projectStore.isArchived)
const hasMore = computed(() => linkStore.links.length < total.value)

watch(() => [props.modelName, props.type], async () => {
    linkStore.filter = ""
    linkStore.resetPagination()
    await linkStore.fetchProjectModelLinks(props.projectId, props.modelName, props.type)
}, { immediate: true })

const debouncedSearch = debounce(async () => {
    await handleSearch()
}, 200);

async function handleSearch() {
    linkStore.resetPagination()
    await linkStore.fetchProjectModelLinks(props.projectId, props.modelName, props.type)
}

function clearSearch() {
    linkStore.filter = ""
    handleSearch()
}

async function handleLoadMore() {
    if (!hasMore.value || loading.value) return

    loading.value = true
    try {
        linkStore.pagination.offset += linkStore.pagination.limit
        await linkStore.fetchProjectModelLinks(props.projectId, props.modelName, props.type)
    } finally {
        loading.value = false
    }
}

async function handleShow(src: string, extension: string) {
    try {
        const response = await fetch(src)
        const blob = await response.blob()
        imageSrc.value = new File([blob], `file.${extension}`, { type: blob.type })
        showImage.value = !showImage.value
    } catch (error) {
        catchError(error)
    }
}

function triggerDelete(protocol: Record<string, any>) {
    protocolToDelete.value = { ...protocol }
    showDeleteConfirmation.value = !showDeleteConfirmation.value
}

async function deleteImage() {
    if (!protocolToDelete.value) return
    deleting.value = true
    try {
        await linkStore.deleteLink(props.projectId, props.modelName, protocolToDelete.value.name, props.type)
        showDeleteConfirmation.value = !showDeleteConfirmation.value
        await handleSearch()
        await modelStore.getStats(props.projectId, props.modelName)
    } finally {
        deleting.value = false
    }
}

async function downloadAllFiles() {
    downloading.value = true
    try {
        await linkStore.downloadFiles(props.projectId, props.modelName, props.type)
    } catch (error) {
        console.error('Error downloading files:', error)
    } finally {
        downloading.value = false
    }
}

// Intersection Observer for infinite scroll
let observer: IntersectionObserver | null = null

onMounted(() => {
    if (loadMoreTrigger.value) {
        observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && hasMore.value && !loading.value) {
                    handleLoadMore()
                }
            },
            { threshold: 0.1 }
        )
        observer.observe(loadMoreTrigger.value)
    }
})

onUnmounted(() => {
    if (observer && loadMoreTrigger.value) {
        observer.unobserve(loadMoreTrigger.value)
        observer.disconnect()
    }
})

// Watch for changes to trigger element
watch(loadMoreTrigger, (newVal, oldVal) => {
    if (observer) {
        if (oldVal) {
            observer.unobserve(oldVal)
        }
        if (newVal) {
            observer.observe(newVal)
        }
    }
}, { flush: 'post' })
</script>

<style scoped>
/* Links Page */
.links-page {
    width: 100%;
}

/* Compact Action Bar */
.links-action-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem 1rem;
    background: var(--va-background-element);
    border-radius: 8px;
    margin-bottom: 1.5rem;
    gap: 1rem;
    flex-wrap: wrap;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.action-bar-left,
.action-bar-right {
    display: flex;
    align-items: center;
    gap: 0.75rem;
}

.action-bar-left {
    flex: 1;
    min-width: 250px;
}

.search-input {
    max-width: 400px;
}

/* Links Card */
.links-card {
    border-radius: 12px;
    box-shadow: var(--shadow-md);
    overflow: hidden;
    border: 1px solid var(--va-background-border);
}

/* Content Section */
.content-section {
    padding: 0;
}

.links-grid {
    width: 100%;
    padding: 1rem;
}

/* Empty State */
.empty-state {
    width: 100%;
    padding: 3rem 2rem;
}

.empty-state-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
}

.empty-icon {
    width: 100px;
    height: 100px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--gradient-primary);
    border-radius: 50%;
    margin-bottom: 1.5rem;
    position: relative;
}

.empty-icon::before {
    content: '';
    position: absolute;
    inset: -8px;
    border-radius: 50%;
    background: linear-gradient(135deg, rgba(var(--va-primary-rgb), 0.05) 0%, rgba(var(--va-secondary-rgb), 0.05) 100%);
    z-index: -1;
}

/* Infinite Scroll Trigger */
.infinite-scroll-trigger {
    width: 100%;
    display: flex;
    justify-content: center;
    padding: 2rem 0;
}

/* Loading More */
.loading-more {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    padding: 1rem;
    width: 100%;
}

/* Responsive */
@media (max-width: 768px) {
    .links-action-bar {
        flex-direction: column;
        align-items: stretch;
        padding: 0.75rem;
    }

    .action-bar-left,
    .action-bar-right {
        width: 100%;
        flex-direction: column;
        min-width: auto;
    }

    .search-input {
        max-width: 100%;
    }

    .action-bar-right :deep(.p-button) {
        width: 100%;
        justify-content: center;
    }

    .empty-state {
        padding: 2rem 1rem;
    }
}

@media (max-width: 480px) {
    .links-action-bar {
        padding: 0.625rem;
        gap: 0.625rem;
    }

    .action-bar-left,
    .action-bar-right {
        gap: 0.5rem;
    }

    .empty-icon {
        width: 80px;
        height: 80px;
    }
}

/* Print styles */
@media print {
    .links-action-bar {
        display: none;
    }
}
</style>