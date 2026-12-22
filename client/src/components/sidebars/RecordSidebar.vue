<template>
    <Transition name="sidebar-slide">
        <div 
            v-if="isVisible" 
            class="fixed inset-0 bg-black/50 z-[1000] flex justify-end items-stretch" 
            @click="closeSidebar"
        >
            <div 
                class="w-full max-w-[800px] bg-white flex flex-col shadow-[-4px_0_24px_rgba(0,0,0,0.15)] overflow-y-auto" 
                @click.stop
            >
                <!-- Header -->
                <div class="flex items-center justify-between p-6 border-b-2 border-slate-200 bg-white sticky top-0 z-10">
                    <div>
                        <h3 class="text-xl font-semibold text-slate-900">
                            {{ sidebarTitle }}
                        </h3>
                        <p v-if="recordStore.showRecordDetails && recordStore.record?.item_id" class="text-sm text-slate-500 mt-1 mb-0">
                            ID: {{ recordStore.record.item_id }}
                        </p>
                    </div>
                    <Button 
                        text
                        icon="pi pi-times"
                        severity="secondary"
                        @click="closeSidebar"
                        class="ml-auto"
                    />
                </div>
                
                <!-- Content -->
                <div class="flex-1 p-6 overflow-y-auto">
                    <slot></slot>
                </div>
            </div>
        </div>
    </Transition>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Button from 'primevue/button'
import { useRecordStore } from '../../stores/record-store'

const recordStore = useRecordStore()

const isVisible = computed(() => {
    return recordStore.showRecordDetails || recordStore.showTSVImportModal || recordStore.showRecordForm
})

const sidebarTitle = computed(() => {
    if (recordStore.showRecordDetails) {
        return 'Record Details'
    }
    if (recordStore.showTSVImportModal) {
        return 'Import Records'
    }
    if (recordStore.showRecordForm) {
        return 'Add New Record'
    }
    return ''
})

function closeSidebar() {
    if (recordStore.showRecordDetails) {
        recordStore.showRecordDetails = false
    }
    if (recordStore.showTSVImportModal) {
        recordStore.showTSVImportModal = false
    }
    if (recordStore.showRecordForm) {
        recordStore.showRecordForm = false
        recordStore.resetForm()
    }
}
</script>

<style scoped>
/* Sidebar Slide Transition */
.sidebar-slide-enter-active,
.sidebar-slide-leave-active {
    transition: opacity 0.3s ease;
}

.sidebar-slide-enter-active > div:last-child,
.sidebar-slide-leave-active > div:last-child {
    transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.sidebar-slide-enter-from {
    opacity: 0;
}

.sidebar-slide-enter-from > div:last-child {
    transform: translateX(100%);
}

.sidebar-slide-leave-to {
    opacity: 0;
}

.sidebar-slide-leave-to > div:last-child {
    transform: translateX(100%);
}
</style>

