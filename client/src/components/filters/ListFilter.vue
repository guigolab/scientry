<template>
  <Listbox
    v-model="modelValue"
    :options="choiceOptions"
    multiple
    option-label="label"
    option-value="value"
    class="list-filter"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Listbox from 'primevue/listbox'

const props = defineProps<{ value: string | null; choices: string[] }>()
const emit = defineEmits(['update:value'])

const choiceOptions = computed(() => props.choices.map((choice) => ({ label: choice, value: choice })))

const modelValue = computed({
  get: () => {
    if (props.value) {
      return props.value.split(',')
    }
    return []
  },
  set: (val: string[]) => emit('update:value', val.length > 0 ? val.join(',') : null),
})
</script>

<style scoped>
.list-filter {
  width: 100%;
  max-height: 180px;
  overflow-y: auto;
}
</style>