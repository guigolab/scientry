<template>
  <div class="breadcrumbs">
    <router-link :to="{ name: 'projects' }" class="breadcrumb-item">
      <i class="pi pi-sitemap" style="font-size: 0.875rem;"></i>
      <span>Projects</span>
    </router-link>
    
    <i class="pi pi-chevron-right breadcrumb-separator" style="font-size: 0.875rem;"></i>
    
    <router-link 
      v-if="projectId"
      :to="{ name: 'project', params: { projectId } }"
      class="breadcrumb-item"
      :class="{ 'active': !modelName }"
    >
      <i class="pi pi-folder" style="font-size: 0.875rem;"></i>
      <span>{{ projectName || projectId }}</span>
    </router-link>
    
    <template v-if="modelName">
      <i class="pi pi-chevron-right breadcrumb-separator" style="font-size: 0.875rem;"></i>
      <span class="breadcrumb-item active">
        <i class="pi pi-box" style="font-size: 0.875rem;"></i>
        <span>{{ modelName }}</span>
      </span>
    </template>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  projectId?: string
  projectName?: string
  modelName?: string
}>()
</script>

<style scoped>
.breadcrumbs {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  background: rgba(255, 255, 255, 0.15);
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(10px);
  flex-wrap: wrap;
}

.breadcrumb-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: rgba(255, 255, 255, 0.85);
  text-decoration: none;
  font-size: 0.9375rem;
  font-weight: 500;
  padding: 0.25rem 0.5rem;
  border-radius: 6px;
  transition: all 0.2s ease;
}

.breadcrumb-item:hover {
  color: white;
  background: rgba(255, 255, 255, 0.2);
}

.breadcrumb-item.active {
  color: white;
  font-weight: 600;
  cursor: default;
  background: rgba(255, 255, 255, 0.25);
}

.breadcrumb-separator {
  color: rgba(255, 255, 255, 0.6);
  opacity: 0.8;
}

/* Responsive */
@media (max-width: 768px) {
  .breadcrumbs {
    padding: 0.625rem 0.875rem;
    gap: 0.5rem;
  }

  .breadcrumb-item {
    font-size: 0.875rem;
    gap: 0.375rem;
  }
  
  .breadcrumb-item span {
    max-width: 120px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

@media (max-width: 480px) {
  .breadcrumb-item span {
    max-width: 80px;
  }
}
</style>

