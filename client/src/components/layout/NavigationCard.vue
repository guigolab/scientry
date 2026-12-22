<template>
  <router-link
    :to="to"
    class="navigation-card"
    :class="{ 'active': active }"
  >
    <Card class="nav-card">
      <template #content>
        <div class="nav-content">
          <i :class="getIconClass(icon)" class="nav-icon"></i>
          <div class="nav-details">
            <h3 class="nav-title">{{ title }}</h3>
            <p class="nav-description">{{ description }}</p>
          </div>
        </div>
      </template>
    </Card>
  </router-link>
</template>

<script setup lang="ts">
import { RouteLocationRaw } from 'vue-router'
import Card from 'primevue/card'
import { getPrimeIcon } from '../../services/primevue'

defineProps<{
  to: RouteLocationRaw
  icon: string
  title: string
  description: string
  active?: boolean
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
.navigation-card {
  width: 100%;
  cursor: pointer;
  transition: all 0.3s ease;
  text-decoration: none;
  display: block;
}

.nav-card {
  width: 100%;
  height: 100%;
  transition: all 0.3s ease;
  border-radius: 12px;
  overflow: hidden;
  border: 2px solid transparent;
}

.navigation-card:hover .nav-card {
  transform: translateX(4px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
  border-color: var(--p-primary-color);
}

.navigation-card.active .nav-card {
  background: linear-gradient(135deg, var(--p-primary-color) 0%, var(--p-secondary-color) 100%);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
  transform: translateX(4px);
  border-color: var(--p-primary-color);
}

.nav-icon {
  font-size: 2rem;
  color: var(--p-primary-color);
  flex-shrink: 0;
}

.navigation-card.active .nav-title,
.navigation-card.active .nav-description,
.navigation-card.active .nav-icon {
  color: white;
}

.nav-content {
  display: flex;
  align-items: center;
  gap: 1.5rem;
}

.active-nav-details {
  color: var(--va-primary);
}
.nav-details {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
}

.nav-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--p-text-color);
  margin: 0;
  text-transform: capitalize;
}

.nav-description {
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
  font-weight: 500;
  margin: 0;
}

/* Responsive */
@media (max-width: 1024px) {
  .navigation-card:hover .nav-card,
  .navigation-card.active .nav-card {
    transform: translateY(-2px);
  }
}

@media (max-width: 768px) {
  .nav-title {
    font-size: 1.125rem;
  }
}

@media (max-width: 480px) {
  .nav-content {
    gap: 1rem;
  }

  .nav-title {
    font-size: 1rem;
  }

  .nav-description {
    font-size: 0.8125rem;
  }
}
</style>

