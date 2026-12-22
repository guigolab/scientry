<template>
  <div class="two-column-layout" :class="layoutClass">
    <!-- Left Column -->
    <div class="left-column">
      <slot name="left"></slot>
    </div>

    <!-- Right Column -->
    <div class="right-column">
      <slot name="right"></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  leftColumnWidth?: string
  gap?: string
}>()

const layoutClass = computed(() => ({
  [`left-${props.leftColumnWidth || '320'}`]: true
}))
</script>

<style scoped>
.two-column-layout {
  display: grid;
  gap: 1.5rem;
  width: 100%;
}

.two-column-layout.left-280 {
  grid-template-columns: 280px 1fr;
}

.two-column-layout.left-320 {
  grid-template-columns: 320px 1fr;
}

.left-column {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.right-column {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

/* Responsive Design */
@media (max-width: 1200px) {
  .two-column-layout.left-320 {
    grid-template-columns: 280px 1fr;
    gap: 1rem;
  }
}

@media (max-width: 1024px) {
  .two-column-layout {
    grid-template-columns: 1fr;
  }

  .left-column {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 1rem;
  }
}

@media (max-width: 768px) {
  .left-column {
    grid-template-columns: 1fr;
  }
}
</style>

