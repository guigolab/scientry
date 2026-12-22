<template>
  <div class="rounded-2xl border border-slate-200 bg-white shadow-sm" style="max-width: 100%;">
      <div class="p-0" style="width: 100%; max-width: 100%;">
        <slot></slot>
      </div>
    <CardFooter
      v-if="showFooter"
      :total="total ?? 0"
      :current-page="currentPage ?? 1"
      :total-pages="totalPages ?? 1"
      @update:current-page="$emit('update:currentPage', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import CardFooter from './CardFooter.vue'

defineProps<{
  showFooter?: boolean
  total?: number
  currentPage?: number
  totalPages?: number
}>()

defineEmits<{
  'update:currentPage': [value: number]
}>()
</script>

<style scoped>
/* Ensure DataTable is properly contained and scrollable */
:deep(.p-datatable) {
  width: 100%;
  max-width: 100%;
  display: block;
}

:deep(.p-datatable-wrapper) {
  overflow-x: auto;
  overflow-y: visible;
  width: 100%;
  max-width: 100%;
  position: relative;
}

:deep(.p-datatable-table) {
  width: auto;
  min-width: 100%;
  table-layout: auto;
}

/* Clean Table Global Styles */
:deep(.clean-table) {
  width: 100%;
}

:deep(.clean-table thead) {
  background: rgb(248 250 252);
}

:deep(.clean-table tbody tr) {
  transition: all 0.2s ease;
}

:deep(.clean-table tbody tr:hover) {
  background: rgba(59, 130, 246, 0.04);
}

:deep(.table-header) {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
  font-size: 0.8125rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: rgb(100 116 139);
}

:deep(.table-header-center) {
  justify-content: center;
}

/* Responsive */
@media (max-width: 480px) {
  :deep(.table-header) {
    font-size: 0.75rem;
  }
}
</style>

