<template>
  <Card class="stat-card">
    <template #content>
      <div class="stat-content">
        <i :class="getIconClass(icon)" class="stat-icon" :style="{ color: getColor(color) }"></i>
        <div class="stat-details">
          <h3 class="stat-value mb-0">{{ value }}</h3>
          <p class="stat-label mb-0">{{ label }}</p>
        </div>
      </div>
    </template>
  </Card>
</template>

<script setup lang="ts">
import Card from 'primevue/card'
import { getPrimeIcon } from '../../services/primevue'

defineProps<{
  icon: string
  value: string | number
  label: string
  color?: string
}>()

function getIconClass(iconName: string): string {
  const primeIcon = getPrimeIcon(iconName)
  if (primeIcon.startsWith('pi-')) {
    return `pi ${primeIcon}`
  }
  return primeIcon
}

function getColor(color?: string): string {
  if (!color) return 'var(--p-primary-color)'
  const colorMap: Record<string, string> = {
    primary: 'var(--p-primary-color)',
    success: 'var(--p-success-color)',
    warning: 'var(--p-warning-color)',
    danger: 'var(--p-danger-color)',
    info: 'var(--p-info-color)',
  }
  return colorMap[color] || color
}
</script>

<style scoped>
.stat-card {
  height: 100%;
  transition: all 0.3s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
}

.stat-content {
  display: flex;
  align-items: center;
  gap: 1.5rem;
}

.stat-details {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
}

.stat-icon {
  font-size: 2.5rem;
  flex-shrink: 0;
}

.stat-details h3,
.stat-value {
  font-size: 2rem;
  font-weight: 600;
  color: var(--p-text-color);
}

.stat-details p,
.stat-label {
  margin: 0;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.mb-0 {
  margin-bottom: 0;
}

/* Responsive */
@media (max-width: 1024px) {
  .stat-details h3 {
    font-size: 1.75rem;
  }
}

@media (max-width: 768px) {
  .stat-details h3 {
    font-size: 1.5rem;
  }
}

@media (max-width: 480px) {
  .stat-content {
    gap: 1rem;
  }

  .stat-details h3 {
    font-size: 1.25rem;
  }

  .stat-details p {
    font-size: 0.75rem;
  }
}
</style>

