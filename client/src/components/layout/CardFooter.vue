<template>
  <div>
    <Divider class="my-0" />
    <div class="card-footer">
      <div class="footer-content">
        <div class="results-info">
          <span class="va-text-secondary">Total:</span>
          <Chip size="small" severity="primary">{{ total }}</Chip>
        </div>
        <Paginator 
          :first="(currentPage - 1) * rowsPerPage"
          :rows="rowsPerPage"
          :totalRecords="total"
          @page="onPageChange"
          :rowsPerPageOptions="[rowsPerPage]"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Chip from 'primevue/chip'
import Paginator from 'primevue/paginator'
import Divider from 'primevue/divider'

const props = defineProps<{
  total: number
  currentPage: number
  totalPages: number
}>()

const emits = defineEmits<{
  'update:currentPage': [value: number]
}>()

const rowsPerPage = computed(() => {
  // Calculate rows per page from total and totalPages
  if (props.totalPages > 0 && props.total > 0) {
    return Math.ceil(props.total / props.totalPages)
  }
  return 10 // Default fallback
})

function onPageChange(event: any) {
  // PrimeVue Paginator uses 0-based first index, convert to 1-based page number
  const newPage = Math.floor(event.first / event.rows) + 1
  emits('update:currentPage', newPage)
}
</script>

<style scoped>
.card-footer {
  background: rgba(var(--va-background-element-rgb), 0.3);
}

.footer-content {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.results-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.my-0 {
  margin-top: 0;
  margin-bottom: 0;
}

/* Responsive */
@media (max-width: 768px) {
  .footer-content {
    flex-direction: column;
    align-items: center;
  }

  .results-info {
    width: 100%;
    justify-content: center;
  }
}
</style>

