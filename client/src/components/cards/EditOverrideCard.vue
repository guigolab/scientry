<template>
  <div class="override-warning-card">
    <div class="warning-header">
      <div class="warning-icon">
        <i class="pi pi-exclamation-triangle" style="font-size: 1.5rem;"></i>
      </div>
      <div>
        <h4 class="warning-title">Override Mode Active</h4>
        <p class="warning-subtitle">Changes to model structure may affect existing data</p>
      </div>
    </div>

    <div class="warning-content">
      <div class="warning-stats">
        <div v-if="totalRecords > 0" class="stat-item">
          <i class="pi pi-database" style="font-size: 0.875rem;"></i>
          <span><strong>{{ totalRecords }}</strong> existing record{{ totalRecords !== 1 ? 's' : '' }}</span>
        </div>
        <div v-if="dependencies.length > 0" class="stat-item">
          <i class="pi pi-link" style="font-size: 0.875rem;"></i>
          <span><strong>{{ dependencies.length }}</strong> dependent model{{ dependencies.length !== 1 ? 's' : '' }}</span>
        </div>
        <div v-if="relatedModelRecordsCounts > 0" class="stat-item">
          <i class="pi pi-sitemap" style="font-size: 0.875rem;"></i>
          <span><strong>{{ relatedModelRecordsCounts }}</strong> related record{{ relatedModelRecordsCounts !== 1 ? 's' : '' }}</span>
        </div>
      </div>

      <div class="warning-footer">
        <i class="pi pi-shield mr-2" style="font-size: 0.875rem;"></i>
        <span><strong>Proceed with caution:</strong> Ensure all changes are intentional and necessary.</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  totalRecords: number
  dependencies: any[]
  relatedModelRecordsCounts: number
  projectId: string
  incomingModel: any
  existingModels: any[]
}>()
</script>

<style scoped>
.override-warning-card {
    background: linear-gradient(135deg, rgba(var(--va-warning-rgb), 0.1) 0%, rgba(var(--va-warning-rgb), 0.05) 100%);
    border-radius: 12px;
    border-left: 4px solid var(--va-warning);
    box-shadow: 0 2px 12px rgba(var(--va-warning-rgb), 0.2);
    overflow: hidden;
}

.warning-header {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1.5rem;
    background: rgba(var(--va-warning-rgb), 0.08);
    border-bottom: 1px solid rgba(var(--va-warning-rgb), 0.2);
}

.warning-icon {
    width: 48px;
    height: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 255, 255, 0.9);
    border-radius: 12px;
    color: var(--va-warning);
    flex-shrink: 0;
}

.warning-title {
    font-size: 1.125rem;
    font-weight: 700;
    color: var(--va-warning);
    margin-bottom: 0.25rem;
}

.warning-subtitle {
    font-size: 0.875rem;
    color: var(--va-textSecondary);
    margin-bottom: 0;
}

.warning-content {
    padding: 1.5rem;
}

.warning-stats {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin-bottom: 1rem;
}

.stat-item {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem;
    background: rgba(255, 255, 255, 0.6);
    border-radius: 8px;
    color: var(--va-textPrimary);
    font-size: 0.9375rem;
}

.stat-item strong {
    color: var(--va-warning);
}

.warning-footer {
    display: flex;
    align-items: center;
    padding: 1rem;
    background: rgba(var(--va-danger-rgb), 0.08);
    border-radius: 8px;
    color: var(--va-textPrimary);
    font-size: 0.875rem;
}

.warning-footer strong {
    color: var(--va-danger);
}

.mr-2 {
    margin-right: 0.5rem;
}

@media (max-width: 768px) {
    .warning-header {
        flex-direction: column;
        text-align: center;
    }

    .stat-item {
        flex-direction: column;
        text-align: center;
        gap: 0.5rem;
    }
}
</style>


