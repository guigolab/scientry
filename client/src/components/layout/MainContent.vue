<template>
  <main class="main-content">
    <div class="content-wrapper" :class="wrapperClass">
      <slot></slot>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  fullWidth?: boolean
  noPadding?: boolean
}>()

const wrapperClass = computed(() => ({
  'full-width': props.fullWidth,
  'no-padding': props.noPadding
}))
</script>

<style scoped>
.main-content {
  width: 100%;
  min-height: calc(100vh - 64px);
  box-sizing: border-box;
}

.content-wrapper {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
}

.content-wrapper.no-padding {
  padding: 0;
}

.content-wrapper.full-width {
  max-width: none;
}

/* Responsive */
@media (max-width: 1200px) {

  .content-wrapper.no-padding {
    padding: 0;
  }
}

@media (max-width: 768px) {

  .content-wrapper.no-padding {
    padding: 0;
  }
}

@media (max-width: 480px) {
  .main-content {
    min-height: calc(100vh - 56px);
  }


  .content-wrapper.no-padding {
    padding: 0;
  }
}

</style>

