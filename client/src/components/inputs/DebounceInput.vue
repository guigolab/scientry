<template>
  <div class="flex flex-col gap-2 w-full" :class="{ 'opacity-60': loading }">
    <label v-if="label" class="text-sm font-semibold text-slate-900">{{ label }}</label>
    <div class="relative flex items-center w-full" :class="{ 'has-icon': icon, 'has-clear': clearable && model }">
      <i v-if="icon" :class="['absolute left-3 text-slate-500 pointer-events-none z-10', getIconClass(icon)]"></i>
      <InputText
        v-model="model"
        :placeholder="placeholder"
        :class="{ 'p-invalid': errorMessage }"
        :disabled="loading"
        @input="handleInput"
        class="w-full"
      />
      <button
        v-if="clearable && model"
        class="absolute right-2 bg-transparent border-none cursor-pointer text-slate-500 p-0 flex items-center justify-center hover:text-slate-700 transition-colors"
        type="button"
        @click="clearValue"
        aria-label="Clear input"
      >
        <i class="pi pi-times"></i>
      </button>
      <span v-if="loading" class="absolute right-2 text-slate-600">
        <i class="pi pi-spinner pi-spin"></i>
      </span>
    </div>
    <small v-if="errorMessage" class="text-sm text-red-600">{{ errorMessage }}</small>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import InputText from 'primevue/inputtext'
import { debounce } from '../../composables/debounce'
import { getPrimeIcon } from '../../services/primevue'

const props = defineProps<{
  parentModel: string
  label?: string
  placeholder?: string
  clearable?: boolean
  icon?: string
  loading?: boolean
  rules?: Array<(value: string) => true | string>
}>()

const emits = defineEmits(['change', 'input'])

const debouncedEmit = debounce((payload: string) => {
  emits('change', payload)
}, 350)

const model = computed({
  get() {
    return props.parentModel
  },
  set(value: string) {
    debouncedEmit(value)
  },
})

const errorMessage = computed(() => {
  if (!props.rules?.length) {
    return ''
  }

  for (const rule of props.rules) {
    const result = rule(model.value)
    if (result !== true) {
      return typeof result === 'string' ? result : 'Invalid value'
    }
  }

  return ''
})

function handleInput(event: Event) {
  const value = (event.target as HTMLInputElement).value
  emits('input', value)
}

function clearValue() {
  emits('input', '')
  debouncedEmit('')
}

function getIconClass(iconName?: string) {
  if (!iconName) {
    return ''
  }
  const primeIcon = getPrimeIcon(iconName)
  return primeIcon.startsWith('pi-') ? `pi ${primeIcon}` : primeIcon
}
</script>

<style scoped>
/* Deep selector for PrimeVue InputText padding when icon/clear button is present */
.has-icon :deep(.p-inputtext) {
  padding-left: 2.5rem;
}

.has-clear :deep(.p-inputtext) {
  padding-right: 2.5rem;
}
</style>