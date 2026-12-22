<template>
  <div class="page-section-header">
    <div class="header-left">
      <i :class="getPrimeIcon(icon)" class="section-icon" style="font-size: 1.5rem; color: var(--p-primary-color);"></i>
      <div>
        <h2 class="va-h3 mb-0">{{ title }}</h2>
        <p class="va-text-secondary">{{ description }}</p>
      </div>
    </div>
    <div v-if="$slots.actions" class="header-right">
      <slot name="actions"></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { getPrimeIcon } from '../../services/primevue/icon-mapping'

defineProps<{
  icon: string
  title: string
  description: string
}>()
</script>

<style scoped>
.page-section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
  flex-wrap: wrap;
  gap: 1rem;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.header-left h2 {
  color: var(--va-text-primary);
}

.header-left p {
  margin: 0;
  font-size: 0.875rem;
}

.section-icon {
  flex-shrink: 0;
}

.header-right {
  display: flex;
  gap: 0.75rem;
}

.mb-0 {
  margin-bottom: 0;
}

/* Responsive */
@media (max-width: 768px) {
  .page-section-header {
    flex-direction: column;
    align-items: flex-start;
  }

  .header-right {
    width: 100%;
  }

  .header-right :deep(> *) {
    width: 100%;
  }
}

@media (max-width: 480px) {
  .header-left {
    gap: 0.75rem;
  }

  .section-icon {
    display: none;
  }
}
</style>

