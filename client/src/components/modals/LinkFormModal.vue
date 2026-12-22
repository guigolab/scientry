<template>
    <Dialog 
        v-model:visible="linkStore.showLinkForm" 
        :modal="true"
        :closable="true"
        :dismissableMask="true"
        :style="{ width: '70rem' }"
        :breakpoints="{ '960px': '90vw', '640px': '95vw' }"
    >
        <template #header>
            <div class="modal-header-content">
                <div class="header-icon">
                    <i :class="type === 'images' ? 'pi pi-image' : 'pi pi-file'" style="font-size: 1.5rem;"></i>
                </div>
                <div class="header-text">
                    <h3 class="va-h3 mb-1 va-text-capitalize">Upload {{ type }}</h3>
                    <p class="va-text-secondary mb-0">Add files to your model</p>
                </div>
            </div>
        </template>
        
        <div class="layout fluid va-gutter-5">
            <form ref="linkForm">
                <!-- File Upload Section -->
                <Card class="upload-card">
                    <template #content>
                        <div class="upload-section">
                            <div v-if="!files.length" class="upload-prompt">
                                <i class="pi pi-cloud-upload" style="font-size: 1.5rem; color: var(--p-primary-color);"></i>
                                <p class="va-text-secondary mb-0">Upload at least one file</p>
                            </div>
                            <FileUpload 
                                mode="basic"
                                :auto="false"
                                :multiple="true"
                                :accept="isImage ? 'image/*' : '*'"
                                :chooseLabel="`Choose ${type} files`"
                                @select="handleFileSelect"
                                class="w-full"
                            />
                        </div>
                    </template>
                </Card>
                <!-- File Items -->
                <div v-for="file, idx in linkStore.files" :key="file.file.name" class="file-item-wrapper">
                    <Card class="file-item-card">
                        <template #header>
                            <div class="file-header">
                                <div class="file-name">
                                    <i class="pi pi-file mr-2" style="color: var(--p-primary-color);"></i>
                                    <span>{{ file.file.name }}</span>
                                </div>
                                <Button 
                                    severity="danger" 
                                    size="small" 
                                    icon="pi pi-trash" 
                                    outlined
                                    @click="handleDelete(idx)"
                                />
                            </div>
                        </template>
                        <template #content>
                            <div class="file-content">
                                <div class="preview-section">
                                    <VueFilesPreview :file="file.preview" height="200px" />
                                </div>
                                <div class="row mt-3">
                                    <div class="flex lg12 md12 sm12 xs12">
                                        <div class="form-field">
                                            <label :for="`name-${idx}`" class="form-label">Name</label>
                                            <span class="p-input-icon-left" style="width: 100%;">
                                                <i class="pi pi-tag" />
                                                <InputText 
                                                    :id="`name-${idx}`"
                                                    v-model="file.name" 
                                                    placeholder="Enter file name"
                                                    :class="{ 'p-invalid': !isNameValid(file.name, idx) }"
                                                    class="w-full"
                                                />
                                            </span>
                                            <small v-if="!isNameValid(file.name, idx)" class="p-error">
                                                {{ getNameError(file.name, idx) }}
                                            </small>
                                        </div>
                                    </div>
                                    <div class="flex lg12 md12 sm12 xs12">
                                        <div class="form-field">
                                            <label :for="`desc-${idx}`" class="form-label">Description</label>
                                            <Textarea 
                                                :id="`desc-${idx}`"
                                                v-model="file.description"
                                                placeholder="Enter file description"
                                                :rows="2"
                                                :autoResize="true"
                                                class="w-full"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </template>
                    </Card>
                </div>
                </form>
        </div>
        
        <template #footer>
            <div class="modal-footer">
                <Button 
                    @click="linkStore.toggleModal" 
                    severity="secondary"
                    outlined
                    label="Cancel"
                />
                <Button 
                    @click="handleSubmit"
                    severity="primary"
                    icon="pi pi-upload"
                    :disabled="!linkStore.files.length"
                    :label="`Upload ${type}`"
                />
            </div>
        </template>
    </Dialog>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useForm } from '../../services/primevue/form';
import { useToast } from '../../services/primevue/toast';
import { useModelStore } from '../../stores/model-store';
import { useLinkStore } from '../../stores/link-store';
import { LinkType } from '../../data/types';
import { success, catchError } from '../../composables/toastMessages';
import LinkService from '../../services/clients/LinkService';
import { VueFilesPreview } from 'vue-files-preview';
import FileUpload from 'primevue/fileupload';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import Card from 'primevue/card';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';

const props = defineProps<{
    projectId: string
    modelName: string
    type: LinkType
}>()

const { init } = useToast()
const { formRef, validate } = useForm()
const linkForm = formRef
const linkStore = useLinkStore()
const loading = ref(false)
const files = ref<File[]>([])

const names = computed(() => linkStore.files.map(({ name }) => name))
const isImage = computed(() => props.type === 'images')
const modelStore = useModelStore()

async function handleSubmit() {

    const entries = linkStore.files.map(({ preview, ...data }) => ({ ...data }))
    const hasEmptyName = entries.some(e => !e.name)
    if (!validate() || !entries.length || hasEmptyName) {
        init({ message: 'All files must have a name', color: 'danger' })
        return
    }

    const payload = new FormData()

    entries.forEach((entry, index) => {
        payload.append('files', entry.file)
        payload.append(`metadata[${index}][name]`, entry.name)
        payload.append(`metadata[${index}][description]`, entry.description)
        payload.append(`metadata[${index}][type]`, props.type)
        payload.append(`metadata[${index}][filename]`, entry.file.name)
    })
    let successfull = false
    try {
        loading.value = true
        const { data } = await LinkService.uploadLinks(props.projectId, props.modelName, payload)
        success('Links correctly created', 1500)
        successfull = true
    } catch (err) {
        successfull = false
        catchError(err)
    }
    finally {
        loading.value = false
        if (successfull) {
            linkStore.toggleModal()
            await modelStore.getStats(props.projectId, props.modelName)
            linkStore.resetFilters()
            await linkStore.fetchProjectModelLinks(props.projectId, props.modelName, props.type)
        }

    }
}

function handleDelete(idx: number) {
    linkStore.files = [...linkStore.files.slice(0, idx), ...linkStore.files.slice(idx + 1)]
}

function handleFileSelect(event: any) {
    const files = Array.from(event.files) as File[]
    const newFiles = files.map(file => ({ 
        name: file.name.replace(/\.[^/.]+$/, ''), // Remove extension for default name
        file, 
        description: '', 
        type: props.type, 
        preview: file 
    }))
    linkStore.files = [...linkStore.files, ...newFiles]
}

function isNameValid(name: string, idx: number): boolean {
    if (!name || !name.trim()) return false
    return names.value.filter((n, i) => n === name && i !== idx).length <= 1
}

function getNameError(name: string, idx: number): string {
    if (!name || !name.trim()) return 'Name is Mandatory'
    if (names.value.filter((n, i) => n === name && i !== idx).length > 1) {
        return `${name} already defined`
    }
    return ''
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

.upload-card {
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
    margin-bottom: 1rem;
}

.upload-section {
    min-height: 120px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
}

.upload-prompt {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 1rem;
}

.file-item-wrapper {
    margin-bottom: 1.5rem;
}

.file-item-card {
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
    transition: all 0.3s ease;
}

.file-item-card:hover {
    box-shadow: var(--shadow-md);
}

.file-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
}

.file-name {
    display: flex;
    align-items: center;
    font-weight: 600;
    color: var(--p-text-color);
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
}

.file-content {
    display: flex;
    flex-direction: column;
    gap: 1rem;
}

.preview-section {
    background: var(--p-surface-100);
    border-radius: 8px;
    padding: 0.5rem;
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

.mr-2 {
    margin-right: 0.5rem;
}

.mt-3 {
    margin-top: 0.75rem;
}

.modal-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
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

    .modal-footer {
        flex-direction: column-reverse;
        gap: 0.75rem;
    }

    .modal-footer button {
        width: 100%;
    }
}
</style>

