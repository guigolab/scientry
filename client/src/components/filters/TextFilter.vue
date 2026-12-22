<template>
  <div class="text-filter">
    <span class="filter-icon">
      <i class="pi pi-search"></i>
    </span>
    <InputText
      v-model="modelValue"
      placeholder="Filter..."
      class="filter-input"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import InputText from 'primevue/inputtext'

const props = defineProps<{ value: any }>()
const emit = defineEmits(['update:value'])

const modelValue = computed({
  get: () => props.value,
  set: (val) => emit('update:value', val),
})
</script>

<style scoped>
.text-filter {
  position: relative;
  width: 100%;
}

.filter-icon {
  position: absolute;
  top: 50%;
  left: 0.75rem;
  transform: translateY(-50%);
  color: var(--p-text-muted-color);
  pointer-events: none;
}

.filter-input {
  width: 100%;
  padding-left: 2.5rem;
}
</style>