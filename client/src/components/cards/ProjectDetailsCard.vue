<template>
  <Card class="project-details-card">
    <template #content>
      <div class="project-details">
        <div class="detail-row">
          <div class="detail-label">
            <i class="pi pi-sitemap" style="font-size: 0.875rem; color: var(--p-primary-color);"></i>
            <span>Project Name</span>
          </div>
          <div class="detail-value">{{ project.name || project.project_id }}</div>
        </div>

        <div class="detail-row">
          <div class="detail-label">
            <i class="pi pi-align-left" style="font-size: 0.875rem; color: var(--p-secondary-color);"></i>
            <span>Description</span>
          </div>
          <div class="detail-value">{{ project.description || '—' }}</div>
        </div>

        <div class="detail-row">
          <div class="detail-label">
            <i class="pi pi-tag" style="font-size: 0.875rem; color: var(--p-info-color);"></i>
            <span>Version</span>
          </div>
          <div class="detail-value">
            <Chip size="small" severity="info">v{{ project.version }}</Chip>
          </div>
        </div>

        <div class="detail-row" v-if="project.models && project.models.length">
          <div class="detail-label">
            <i class="pi pi-box" style="font-size: 0.875rem; color: var(--p-success-color);"></i>
            <span>Models</span>
          </div>
          <div class="detail-value">
            <div class="models-list">
              <Chip 
                v-for="model in project.models.slice(0, 5)" 
                :key="model.name || model" 
                size="small" 
                severity="success"
                outlined
              >
                {{ model.name || model }}
              </Chip>
              <Chip 
                v-if="project.models.length > 5"
                size="small"
                severity="info"
              >
                +{{ project.models.length - 5 }} more
              </Chip>
            </div>
          </div>
        </div>
      </div>
    </template>
  </Card>
</template>

<script setup lang="ts">
import Card from 'primevue/card'
import Chip from 'primevue/chip'

defineProps<{
  project: any
}>()
</script>

<style scoped>
.project-details-card {
  border-radius: 12px;
  border: 1px solid var(--p-border-color);
}

.project-details {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.detail-row {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  background: var(--p-surface-100);
  border-radius: 8px;
}

.detail-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--p-text-muted-color);
}

.detail-value {
  font-size: 0.9375rem;
  color: var(--p-text-color);
  font-weight: 500;
}

.models-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>

