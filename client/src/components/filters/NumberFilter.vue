<template>
  <div class="row">
    <div class="flex lg12 md12 sm12 xs12">
      <div class="number-filter">
        <span class="filter-icon">
          <i class="pi pi-hashtag"></i>
        </span>
        <InputNumber
          v-model="modelValue"
          :placeholder="queryOperator === 'range' ? 'From' : 'Filter...'"
          class="filter-input"
        />
      </div>
    </div>
    <div v-if="queryOperator === 'range'" class="flex lg12 md12 sm12 xs12">
      <div class="number-filter">
        <span class="filter-icon">
          <i class="pi pi-hashtag"></i>
        </span>
        <InputNumber
          v-model="modelSecondValue"
          placeholder="To"
          class="filter-input"
        />
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import InputNumber from 'primevue/inputnumber'
import { QueryOperator } from '../../data/types'

const props = defineProps<{ value: any; secondValue: any; queryOperator: QueryOperator }>()
const emit = defineEmits(['update:value', 'update:secondValue'])

const modelValue = computed({
  get: () => props.value,
  set: (val) => emit('update:value', val),
})

const modelSecondValue = computed({
  get: () => props.secondValue,
  set: (val) => emit('update:secondValue', val),
})
</script>

<style scoped>
.number-filter {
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