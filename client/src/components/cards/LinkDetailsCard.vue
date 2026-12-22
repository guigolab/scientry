<template>
    <Card>
        <template #content>
            <div class="row flex-nowrap">
                <div class="flex">
                    <div class="basis-48 file-placeholder cursor-pointer content-center flex flex-col justify-space-between relative"
                        @click="emits('show', src, link.extension)">
                        <div class="flex-1 flex-d  justify-center w-full">
                            <Button size="small" severity="secondary" text icon="pi pi-eye" />
                        </div>
                        <div class="placeholder-footer w-full flex justify-between items-center px-2 py-1">
                            <span class="ext-label">{{ link.extension?.toUpperCase() || '' }}</span>
                        </div>
                    </div>
                </div>
                <div class="flex flex-1">
                    <div class="row flex-nowrap">
                        <div class="flex">
                            <p class="font-semibold word-wrap-anywhere">{{ link.name }}</p>
                            <p class="va-text-secondary font-size-8 mt-1">{{ link.description ?
                                link.description : 'No description available' }}</p>
                        </div>
                        <div class="flex">
                            <Button 
                                v-if="role === 'admin' || role === 'project_manager' || role === 'data_manager'" 
                                size="small" 
                                severity="danger" 
                                icon="pi pi-trash"
                                @click="emits('delete', link)" 
                            />
                        </div>
                    </div>
                    <div class="spacer"></div>
                    <div class="row align-center justify-space-between">
                        <div class="flex" style="padding:.5rem">
                            <div class="row">
                                <div class="flex" style="padding:.5rem">
                                    <Chip size="small" severity="secondary" outlined>
                                        <i class="pi pi-user" style="font-size: 0.75rem; margin-right: 0.25rem;"></i>
                                        {{ link.created_by }}
                                    </Chip>

                                </div>
                                <div class="flex" style="padding:.5rem">
                                    <Chip size="small" severity="secondary" outlined>
                                        <i class="pi pi-calendar" style="font-size: 0.75rem; margin-right: 0.25rem;"></i>
                                        {{ formattedDate }}
                                    </Chip>
                                </div>
                            </div>
                        </div>
                        <div class="flex" style="padding:.5rem">
                            <Button 
                                size="small" 
                                severity="secondary"
                                text
                                @click="linkStore.downloadFile(link.hash, fileName)" 
                                label="Download"
                            />
                        </div>
                    </div>
                </div>
            </div>
        </template>
    </Card>

</template>
<script setup lang="ts">
import { computed } from 'vue';
import { FileModelLink, LinkType } from '../../data/types';
import { useProjectStore } from '../../stores/project-store';
import { useLinkStore } from '../../stores/link-store';
import { useGlobalStore } from '../../stores/global-store';
import Chip from 'primevue/chip';
import Card from 'primevue/card';

const gStore = useGlobalStore()
const role = computed(() => gStore.user.role)

const props = defineProps<{
    link: FileModelLink,
    type: LinkType,
    color?: string
}>()

const linkStore = useLinkStore()
const projectStore = useProjectStore()
const emits = defineEmits(['delete', 'show'])

const baseURL = import.meta.env.VITE_API_PATH ?
    import.meta.env.VITE_API_PATH : import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL + 'api' : import.meta.env.BASE_URL + '/api'

const src = computed(() => `${baseURL}/files/${props.link.hash}/download`)
//get extension from path
const fileName = computed(() => props.link.extension ? `${props.link.name}.${props.link.extension}` : props.link.name)
const isArchived = computed(() => projectStore.isArchived)

const formattedDate = computed(() => props.link.created ? new Date(props.link.created.$date).toLocaleDateString("en-US") : null)

function formatSize(size: number) {
    if (size < 1024) return size + ' B'
    if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB'
    return (size / (1024 * 1024)).toFixed(1) + ' MB'
}
</script>

<style scoped>
.basis-48 {
    width: 6.5rem;
    min-width: 6.5rem;
    height: 6.5rem;
    min-height: 6.5rem;
    padding: 0.5rem;
}

.items-center {
    align-items: center;
}

.justify-center {
    justify-content: center;
}

.content-center {
    align-content: center;
}

.flex-d {
    display: flex;
}

.flex-row {
    flex-direction: row;
    display: flex;
}

.flex-nowrap {
    flex-wrap: nowrap;
}

.flex-grow-0 {
    flex-grow: 0;
}

.flex-shrink-0 {
    flex-shrink: 0;
}

.cursor-pointer {
    cursor: pointer;
}

.mt-1 {
    margin-top: 0.25rem;
}

.font-size-8 {
    font-size: 0.8rem;
}

.transition-transform {
    transition: transform 0.2s ease-in-out;
}

.transition-opacity {
    transition: opacity 0.2s ease-in-out;
}

.hover\:scale-105:hover {
    transform: scale(1.05);
}

.hover\:opacity-80:hover {
    opacity: 0.8;
}

.line-clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}

.font-semibold {
    font-weight: 600;
}

.truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.gap-1 {
    gap: 0.25rem;
}

.gap-2 {
    gap: 0.5rem;
}


.p-3 {
    padding: 0.75rem;
}

.mb-1 {
    margin-bottom: 0.25rem;
}

.mt-2 {
    margin-top: 0.5rem;
}

.ml-2 {
    margin-left: 0.5rem;
}

.file-placeholder {
    background: linear-gradient(135deg, var(--va-backgroundElement) 0%, var(--va-backgroundSecondary) 100%);
    border-radius: 8px;
    box-shadow: var(--shadow-sm);
    transition: all 0.3s ease;
    border: 2px solid transparent;
    position: relative;
}

.file-placeholder:hover {
    box-shadow: var(--shadow-md);
    border-color: var(--va-primary);
    transform: translateY(-2px);
}

.placeholder-footer {
    background: rgba(255, 255, 255, 0.9);
    border-bottom-left-radius: 8px;
    border-bottom-right-radius: 8px;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--va-textSecondary);
    position: absolute;
    left: 0;
    bottom: 0;
    height: 1.5rem;
}

.ext-label {
    color: var(--va-primary);
    font-weight: 700;
}

.size-label {
    color: var(--va-neutral);
}

.word-wrap-anywhere {
    word-wrap: anywhere;
}
</style>