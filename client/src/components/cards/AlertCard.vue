<template>
    <Card class="alert-card" :class="`alert-${color}`">
        <template #content>
            <div class="row align-center">
                <div class="flex">
                    <i :class="getIconClass(icon)" class="alert-icon"></i>
                </div>
                <div class="flex">
                    <h3 class="alert-message">
                        {{ message }}
                    </h3>
                </div>
            </div>
        </template>
    </Card>
</template>
<script setup lang="ts">
import Card from 'primevue/card'
import { getPrimeIcon } from '../../services/primevue'

const props = defineProps<{
    message: string
    icon: string
    color: string
}>()

function getIconClass(iconName: string): string {
  const primeIcon = getPrimeIcon(iconName)
  if (primeIcon.startsWith('pi-')) {
    return `pi ${primeIcon}`
  }
  return primeIcon
}
</script>

<style scoped>
.alert-card {
  border-left: 4px solid;
}

.alert-primary {
  border-left-color: var(--p-primary-color);
}

.alert-success {
  border-left-color: var(--p-success-color);
}

.alert-warning {
  border-left-color: var(--p-warning-color);
}

.alert-danger {
  border-left-color: var(--p-danger-color);
}

.alert-info {
  border-left-color: var(--p-info-color);
}

.alert-icon {
  font-size: 1.5rem;
}

.alert-message {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}
</style>