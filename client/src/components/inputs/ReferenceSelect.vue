<template>
  <div class="reference-select">
    <label class="input-label">Reference Record</label>
    <AutoComplete
      v-model="selectedValue"
      :suggestions="suggestions"
      :dropdown="true"
      :force-selection="true"
      :complete-on-focus="true"
      :disabled="noReferenceItems"
      :loading="searchLoading"
      placeholder="Type to search"
      empty-message="No records found, refine your search criteria"
      @complete="handleComplete"
    />
    <small v-if="!selectedValue" class="helper-text">Field is mandatory</small>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AutoComplete from 'primevue/autocomplete'
import { useRecordStore } from '../../stores/record-store'
import RecordService from '../../services/clients/RecordService'
import { useToast } from '../../services/primevue/toast'
import { useModelStore } from '../../stores/model-store'

const props = defineProps<{
  projectId: string
  modelName: string
}>()

const { init } = useToast()
const recordStore = useRecordStore()
const modelStore = useModelStore()
const searchLoading = ref(false)
const referenceRecords = ref<Record<string, any>[]>([])
const noReferenceItems = ref(false)
const refModelName = computed(() => modelStore.refModel?.name)

const suggestions = computed(() => referenceRecords.value.map((record) => record.item_id))

const selectedValue = computed({
  get: () => recordStore.recordForm.reference_id,
  set: (value: string | null) => {
    recordStore.recordForm.reference_id = value ?? ''
  },
})

onMounted(async () => {
  await getRecords('')
})

type CompleteEvent = { originalEvent: Event; query: string }

async function handleComplete(event: CompleteEvent) {
  await getRecords(event.query)
}

async function getRecords(filter: string) {
  if (!refModelName.value) return
  try {
    searchLoading.value = true
    const { data } = await RecordService.getItems(props.projectId, refModelName.value, { filter })
    referenceRecords.value = [...data.data]
    noReferenceItems.value = referenceRecords.value.length === 0
  } catch (err) {
    console.error(err)
    init({ message: 'Error fetching records, check the logs', color: 'danger' })
  } finally {
    searchLoading.value = false
  }
}
</script>

<style scoped>
.reference-select {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.input-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--p-text-color);
}

.helper-text {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}
</style>
