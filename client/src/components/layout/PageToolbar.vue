<template>
  <div class="page-toolbar">
    <slot></slot>
  </div>
</template>

<script setup lang="ts">
</script>

<style scoped>
.page-toolbar {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 1.5rem;
}

/* Responsive */
@media (max-width: 1024px) {
  .page-toolbar {
    gap: 0.875rem;
  }
}

@media (max-width: 768px) {
  .page-toolbar {
    flex-direction: column;
  }
}

@media (max-width: 480px) {
  .page-toolbar {
    margin-bottom: 1rem;
  }
}
</style>

