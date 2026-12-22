<template>
    <Card class="id-format-preview-card">
        <template #content>
            <div class="row">
                <div class="flex">
                    <h4 class="va-h6">
                        How your record identifiers will be constructed:
                    </h4>
                </div>
            </div>
            <div v-if="refModelIdFields && inheritReferenceId" class="row align-center">
                <div class="flex">
                    <span class="va-text-secondary">
                        Inherited from {{ refModel }}:
                    </span>
                </div>
                <div class="flex">
                    <Chip severity="primary" size="small">
                        {{ refModelIdFields.join('_') }}_
                    </Chip>
                </div>
            </div>
            <div class="row align-center">
                <div class="flex">
                    <span class="va-text-secondary">
                        {{ modelName }}'s identifiers:
                    </span>
                </div>
                <div class="flex">
                    <Chip v-for="field in modelId" :key="field" severity="success" size="small" class="mr-2">
                        {{ field }}
                    </Chip>
                </div>
            </div>
            <Divider/>
            <div class="row">
                <div class="flex">
                    <p class="va-text-secondary">
                        Final identifier format:
                    </p>
                </div>
            </div>
            <div class="row">
                <div class="flex">
                    <Card class="identifier-preview va-text-bold">
                        <template #content>
                            <span v-if="refModelIdFields && inheritReferenceId" class="ref-model-id">
                                {{ refModelIdFields.join('_') }}_
                            </span>
                            <span class="model-id">
                                {{ modelId.join('_') }}
                            </span>
                        </template>
                    </Card>
                </div>
            </div>
            <div class="alert alert-info alert-outline">
                <div class="alert-icon">
                    <i class="pi pi-info-circle"></i>
                </div>
                <p>The attributes used for the identifier will be saved as required</p>
            </div>
        </template>
    </Card>
</template>
<script setup lang="ts">
import Chip from 'primevue/chip'
import Divider from 'primevue/divider'
import Card from 'primevue/card'

const props = defineProps<{
    modelName: string,
    modelId: string[],
    refModel?: string,
    refModelIdFields?: string[],
    inheritReferenceId?: boolean,
}>()


</script>
<style scoped>

.identifier-preview {
    background-color: var(--va-background-element);
}

.ref-model-id {
    color: var(--va-primary);
}

.model-id {
    color: var(--va-success);
}
</style>