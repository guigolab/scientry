<template>
  <Card class="toolbar-group" :class="{ 'full-width': fullWidth }">
    <template #content>
      <div v-if="label" class="group-label">
        <i v-if="icon" :class="getPrimeIcon(icon)" style="font-size: 0.875rem;"></i>
        <span>{{ label }}</span>
      </div>
      <div class="group-content">
        <slot></slot>
      </div>
    </template>
  </Card>
</template>

<script setup lang="ts">
import { getPrimeIcon } from '../../services/primevue/icon-mapping'

defineProps<{
  label?: string
  icon?: string
  fullWidth?: boolean
}>()
</script>

<style scoped>
.toolbar-group {
  flex: 1;
  min-width: 200px;
  border-radius: 12px;
  border: 1px solid var(--va-background-border);
  box-shadow: var(--shadow-sm);
  transition: all 0.3s ease;
}

.toolbar-group:hover {
  box-shadow: var(--shadow-md);
  transform: translateY(-1px);
}

.toolbar-group.full-width {
  flex: 1 1 100%;
  min-width: 100%;
}

.group-label {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--va-text-secondary);
  margin-bottom: 0.75rem;
}

.group-content {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.group-content :deep(> *) {
  flex: 1;
  min-width: fit-content;
}

/* Responsive */
@media (max-width: 768px) {
  .toolbar-group {
    min-width: 100%;
  }

  .group-content {
    flex-direction: column;
  }

  .group-content :deep(> *) {
    width: 100%;
  }
}

@media (max-width: 480px) {
  .group-label {
    font-size: 0.6875rem;
  }
}
</style>

