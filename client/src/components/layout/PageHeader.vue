<template>
  <div class="page-header" :class="`header-${variant}`">
    <div class="header-content">
      <div class="title-section">
        <div class="title-row">
          <i v-if="icon" :class="getPrimeIcon(icon)" class="header-icon" style="font-size: 1.5rem;"></i>
          <div class=" mb-2">
            <h1 class="va-h1">{{ title }}</h1>
            <p v-if="description" class="va-text-secondary">
              {{ description }}
            </p>
          </div>
        </div>

        <div v-if="$slots.badges || badges?.length" class="badges-row mt-2">
          <slot name="badges">
            <Chip v-for="(badge, index) in badges" :key="index" :severity="badge.color || 'info'" size="small">
              <i v-if="badge.icon" :class="badge.icon" class="mr-1" style="font-size: 0.75rem;"></i>
              {{ badge.label }}
            </Chip>
          </slot>
        </div>
      </div>
      <div v-if="$slots.actions" class="action-buttons">
        <slot name="actions"></slot>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import Chip from 'primevue/chip'
import { getPrimeIcon } from '../../services/primevue/icon-mapping'

interface Badge {
  label: string
  color?: string
  icon?: string
}

defineProps<{
  title: string
  icon?: string
  description?: string
  badges?: Badge[]
  variant?: 'dashboard' | 'project' | 'model'
}>()
</script>

<style scoped>


/* Breadcrumbs Section */
.breadcrumbs-section {
  margin-bottom: 1.5rem;
}

.header-content {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 2rem;
  flex-wrap: wrap;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.5rem;
}

.header-icon {
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
}

.title-section h1 {
  margin-bottom: 0;
}

.title-section .va-text-secondary {
  font-size: 1rem;
}

.badges-row {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.action-buttons {
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  flex-wrap: wrap;
}

.mb-2 {
  margin-bottom: 0.5rem;
}

.mt-2 {
  margin-top: 0.5rem;
}

.mr-1 {
  margin-right: 0.25rem;
}

/* Responsive Design */
@media (max-width: 1024px) {
  .page-header {
    padding: 1.75rem;
    margin-bottom: 2rem;
  }
}

@media (max-width: 768px) {
  .header-content {
    flex-direction: column;
    gap: 1.5rem;
  }

  .action-buttons {
    width: 100%;
  }

  .page-header {
    padding: 1.5rem;
    border-radius: 8px;
    margin-bottom: 1.75rem;
  }

  .title-section h1 {
    font-size: 1.75rem;
  }

  .title-section .va-text-secondary {
    font-size: 0.875rem;
  }
}

@media (max-width: 480px) {
  .page-header {
    padding: 1.25rem;
    border-radius: 6px;
    margin-bottom: 1.25rem;
  }

  .title-section h1 {
    font-size: 1.5rem;
  }

  .title-section .va-text-secondary {
    font-size: 0.8125rem;
  }

  .action-buttons {
    flex-direction: column;
    gap: 0.5rem;
  }
}

/* Print styles */
@media print {
  .action-buttons {
    display: none !important;
  }

  .page-header {
    padding: 1rem !important;
    box-shadow: none !important;
  }
}
</style>
