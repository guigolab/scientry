<template>
  <div class="statistics-grid">
    <slot></slot>
  </div>
</template>

<script setup lang="ts">
</script>

<style scoped>
.statistics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 1rem;
  width: 100%;
  margin-bottom: 2.5rem;
}

@media (max-width: 1024px) {
  .statistics-grid {
    margin-bottom: 2rem;
  }
}

@media (max-width: 768px) {
  .statistics-grid {
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    margin-bottom: 1.75rem;
  }
}

@media (max-width: 480px) {
  .statistics-grid {
    grid-template-columns: 1fr;
    gap: 0.75rem;
    margin-bottom: 1.25rem;
  }
}
</style>

