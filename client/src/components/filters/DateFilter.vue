<template>
  <div class="row">
    <div class="flex lg12 md12 sm12 xs12">
      <Calendar
        v-model="primaryDate"
        :placeholder="queryOperator === 'range' ? 'From' : 'Filter...'"
        show-icon
        date-format="yy-mm-dd"
        class="w-full"
      />
    </div>
    <div v-if="queryOperator === 'range'" class="flex lg12 md12 sm12 xs12">
      <Calendar
        v-model="secondaryDate"
        placeholder="To"
        show-icon
        date-format="yy-mm-dd"
        class="w-full"
      />
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import Calendar from 'primevue/calendar'
import { QueryOperator } from '../../data/types'
import { formatDate } from '../../composables/formatDate'

const props = defineProps<{ value: string | null; secondValue: string | null; queryOperator: QueryOperator }>()
const emit = defineEmits(['update:value', 'update:secondValue'])

const primaryDate = computed<Date | null>({
  get: () => (props.value ? new Date(props.value) : null),
  set: (val) => emit('update:value', val ? formatDate(val) : null),
})

const secondaryDate = computed<Date | null>({
  get: () => (props.secondValue ? new Date(props.secondValue) : null),
  set: (val) => emit('update:secondValue', val ? formatDate(val) : null),
})
</script>