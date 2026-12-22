<template>
    <Card class="model-details-card">
        <template #content>
            <div class="row align-center">
                <div class="flex">
                    <h3 class="va-h6">
                        {{ title }}
                    </h3>
                    <p class="va-text-secondary">{{
                        model.description ? model.description : 'No description available' }}</p>
                </div>
                <div v-if="model.reference_model" class="flex">
                    <Chip severity="secondary" size="small">
                        <i class="pi pi-link" style="font-size: 0.75rem; margin-right: 0.25rem;"></i>
                        {{ model.reference_model }}
                    </Chip>
                </div>
                <div class="flex" v-if="model.inherit_reference_id">
                    <Chip size="small" severity="warning">
                        Inherits IDs from {{ model.reference_model }}
                    </Chip>
                </div>
            </div>
        </template>
        <template #content>
            <p> <strong>ID Fields: </strong></p>
            <div style="padding-left: 6px;" class="row">
                <div class="flex lg12 md12 sm12">
                    {{ model.id_format.join(', ') }}
                </div>
            </div>
        </template>
        <template #content>
            <p> <strong>Fields: </strong></p>
            <div style="padding-left: 6px;" v-for="field in model.fields" class="row">
                <div class="flex lg12 md12 sm12 xs12">
                    <p><strong>{{ field.key }}</strong></p>
                    <ul style="padding-left: 6px;">
                        <li>
                            Type: <span>{{ field.type }}</span>
                        </li>
                        <li v-if="field.description">
                            Description: <span>{{ field.required }}</span>
                        </li>
                        <li>
                            Required: <span>{{ field.required }}</span>
                        </li>
                        <li v-if="field.type === 'select'">
                            Multiple Choice: <span>{{ !!field.multi }}</span>
                        </li>
                        <li v-if="field.choices">
                            Options: <span>{{ field.choices.join(', ') }}</span>
                        </li>
                        <li v-if="field.regex">
                            Regex: <span>{{ field.regex }}</span>
                        </li>
                    </ul>
                </div>
            </div>
        </template>
    </Card>

</template>
<script setup lang="ts">
import { ResearchModel } from '../../data/types';
import Chip from 'primevue/chip';
import Card from 'primevue/card';

const props = defineProps<{
    model: ResearchModel
    title: string
}>()

</script>