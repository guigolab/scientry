<template>
    <div class="row">
        <div class="flex lg12 md12 sm12 xs12">
            <div class="row align-center justify-space-between mb-4">
                <div class="flex">
                    <h3 class="va-h3 va-text-capitalize">
                        Upload {{ type }}
                    </h3>
                </div>
                <div class="flex">
                    <Button @click="goBack()" label="Back" />
                </div>
            </div>
            <div class="layout fluid va-gutter-5">
                <form ref="linkForm">
                    <div class="row">
                        <div class="flex lg12 md12 sm12 xs12">
                            <p v-if="!files.length" class="va-text-danger">
                                Upload at least one file
                            </p>
                            <FileUpload
                                mode="basic"
                                :auto="false"
                                :multiple="true"
                                :accept="type === 'images' ? 'image/*' : '*'"
                                :chooseLabel="`Upload ${type}`"
                                @select="handleFileSelect"
                                class="w-full"
                            />
                        </div>
                    </div>
                    <div v-for="file, idx in linkStore.files" :key="file.file.name" class="row">
                        <div class="flex lg12 md12 sm12 xs12">
                            <Card>
                                <template #content>
                                    <div class="file-upload-card-content">
                                        <div class="file-preview">
                                            <VueFilesPreview :file="file.preview" height="300px" width="300px" />
                                        </div>
                                        <div class="file-details">
                                            <div class="form-section">
                                                <div class="row justify-space-between align-center">
                                                    <div class="flex">
                                                        <div class="form-field">
                                                            <label for="file-name" class="form-label">Name</label>
                                                            <InputText
                                                                id="file-name"
                                                                v-model="file.name"
                                                                placeholder="Name"
                                                                :class="{ 'p-invalid': !file.name || names.filter(n => n === file.name).length > 1 }"
                                                                class="w-full"
                                                            />
                                                            <small v-if="!file.name" class="p-error">Name is Mandatory</small>
                                                            <small v-else-if="names.filter(n => n === file.name).length > 1" class="p-error">{{ file.name }} already defined</small>
                                                        </div>
                                                    </div>
                                                    <div class="flex">
                                                        <Button @click="handleDelete(idx)"
                                                            icon="pi pi-trash" severity="danger" label="Delete" />
                                                    </div>
                                                </div>
                                            </div>
                                            <div class="form-section">
                                                <div class="form-field">
                                                    <label for="file-description" class="form-label">Description</label>
                                                    <Textarea
                                                        id="file-description"
                                                        v-model="file.description"
                                                        placeholder="File description"
                                                        :rows="2"
                                                        :autoResize="true"
                                                        class="w-full"
                                                    />
                                                </div>
                                            </div>
                                            <div class="form-section">
                                                <div class="row justify-space-between align-center">
                                                    <div class="flex">
                                                        <div class="row align-center">
                                                            <div class="flex">
                                                                <Chip size="small" severity="secondary" outlined>
                                                                    <i class="pi pi-file" style="font-size: 0.75rem; margin-right: 0.25rem;"></i>
                                                                    {{ file.file.name }}
                                                                </Chip>
                                                            </div>
                                                            <div class="flex">
                                                                <Chip size="small" severity="secondary" outlined>
                                                                    <i class="pi pi-file" style="font-size: 0.75rem; margin-right: 0.25rem;"></i>
                                                                    {{ file.file.name.split('.').pop() }}
                                                                </Chip>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </template>
                            </Card>
                        </div>
                    </div>
                </form>
            </div>
            <div class="row justify-end mt-4">
                <div class="flex">
                    <Button @click="handleSubmit" :loading="loading" label="Submit" />
                </div>
            </div>
        </div>
    </div>

    <!-- Preview Modal -->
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
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useForm } from '../services/primevue/form';
import { useToast } from '../services/primevue/toast';
import { useModelStore } from '../stores/model-store';
import { useLinkStore } from '../stores/link-store';
import { LinkType } from '../data/types';
import { success, catchError } from '../composables/toastMessages';
import LinkService from '../services/clients/LinkService';
import { VueFilesPreview } from 'vue-files-preview';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import Chip from 'primevue/chip';
import Dialog from 'primevue/dialog';
import Card from 'primevue/card';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import FileUpload from 'primevue/fileupload';

const router = useRouter()
const { init } = useToast()
const { formRef, validate } = useForm()
const linkForm = formRef
const linkStore = useLinkStore()
const loading = ref(false)
const files = ref<File[]>([])
const showImage = ref(false)
const imageSrc = ref<File | undefined>(undefined)
const names = computed(() => linkStore.files.map(({ name }) => name))

const props = defineProps<{
    projectId: string
    modelName: string
    type: LinkType
}>()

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
            await modelStore.getStats(props.projectId, props.modelName)
            linkStore.resetFilters()
            await linkStore.fetchProjectModelLinks(props.projectId, props.modelName, props.type)
            goBack()
        }
    }
}

function handleDelete(idx: number) {
    linkStore.files = [...linkStore.files.slice(0, idx), ...linkStore.files.slice(idx + 1)]
}

function handleUpdate(files: File[]) {
    linkStore.files = [...files.map(file => ({ name: file.name, file, description: '', type: props.type, preview: file }))]
}

function goBack() {
    router.push({ name: props.type, params: { modelName: props.modelName, projectId: props.projectId } })

}

</script>

<style scoped>
.mb-4 {
    margin-bottom: 1rem;
}

.mt-4 {
    margin-top: 1rem;
}

.justify-end {
    justify-content: flex-end;
}
</style>