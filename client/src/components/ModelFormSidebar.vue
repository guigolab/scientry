<template>
    <Transition name="sidebar-slide">
        <div v-if="modelStore.showModelFormSidebar" class="fixed inset-0 bg-black/50 z-[1000] flex justify-end items-stretch" @click="closeSidebar">
            <div class="w-full max-w-[800px] bg-white flex flex-col shadow-[-4px_0_24px_rgba(0,0,0,0.15)] overflow-y-auto" @click.stop>
                <div class="flex items-center justify-between p-6 border-b-2 border-slate-200 bg-white sticky top-0 z-10">
                    <h3 class="text-xl font-semibold text-slate-900">
                        {{ modelStore.editingModelIndex !== null ? `Edit: ${getModelName()}` : 'Create New Model' }}
                    </h3>
                    <Button 
                        text
                        icon="pi pi-times"
                        severity="secondary"
                        @click="closeSidebar"
                        class="ml-auto"
                    />
                </div>
                <div class="flex-1 p-6 overflow-y-auto">
                    <div class="w-full relative flex flex-col gap-6">
                        <!-- Mode Toggle (for standalone edit with records) -->
                        <Transition name="alert-fade">
                            <div v-if="showModeToggle" class="w-full mb-4">
                                <div class="rounded-xl border-2 border-blue-500 bg-blue-50 p-4 flex items-center justify-between">
                                    <div class="flex items-center gap-3">
                                        <i class="pi pi-shield text-blue-600"></i>
                                        <div>
                                            <h4 class="text-sm font-semibold text-blue-900 mb-1">
                                                {{ isControlledMode ? 'Controlled Mode' : 'Override Mode' }}
                                            </h4>
                                            <p class="text-xs text-blue-700 mb-0">
                                                {{ isControlledMode 
                                                    ? 'Safe editing mode - only descriptions can be changed' 
                                                    : 'Override mode active - all fields can be edited' }}
                                            </p>
                                        </div>
                                    </div>
                                    <Button
                                        :label="isControlledMode ? 'Switch to Override Mode' : 'Switch to Controlled Mode'"
                                        :severity="isControlledMode ? 'warning' : 'secondary'"
                                        size="small"
                                        outlined
                                        @click="toggleEditMode"
                                    />
                                </div>
                            </div>
                        </Transition>

                        <!-- Override Warning Banner -->
                        <Transition name="alert-fade">
                            <div v-if="showBanner" class="w-full mb-4">
                                <div class="rounded-xl border-l-4 border-amber-500 shadow-[0_2px_12px_rgba(var(--va-warning-rgb),0.2)] overflow-hidden" style="background: linear-gradient(135deg, rgba(var(--va-warning-rgb), 0.1) 0%, rgba(var(--va-warning-rgb), 0.05) 100%);">
                                    <div class="flex items-center gap-4 p-6 border-b border-amber-500/20" style="background: rgba(var(--va-warning-rgb), 0.08);">
                                        <div class="w-12 h-12 flex items-center justify-center bg-white/90 rounded-xl text-amber-500 shrink-0">
                                            <i class="pi pi-exclamation-triangle text-2xl"></i>
                                        </div>
                                        <div>
                                            <h4 class="text-lg font-bold text-amber-500 mb-1">Override Mode Active</h4>
                                            <p class="text-sm text-slate-600 mb-0">Changes to model structure may affect existing data</p>
                                        </div>
                                    </div>

                                    <div class="p-6">
                                        <div class="flex flex-col gap-3 mb-4">
                                            <div v-if="totalRecords > 0" class="flex items-center gap-3 p-3 bg-white/60 rounded-lg text-[0.9375rem]">
                                                <i class="pi pi-database text-sm"></i>
                                                <span><strong class="text-amber-500">{{ totalRecords }}</strong> existing record{{ totalRecords !== 1 ? 's' : '' }}</span>
                                            </div>
                                            <div v-if="dependencies.length > 0" class="flex items-center gap-3 p-3 bg-white/60 rounded-lg text-[0.9375rem]">
                                                <i class="pi pi-link text-sm"></i>
                                                <span><strong class="text-amber-500">{{ dependencies.length }}</strong> dependent model{{ dependencies.length !== 1 ? 's' : '' }}</span>
                                            </div>
                                            <div v-if="totalRelatedRecords > 0" class="flex items-center gap-3 p-3 bg-white/60 rounded-lg text-[0.9375rem]">
                                                <i class="pi pi-sitemap text-sm"></i>
                                                <span><strong class="text-amber-500">{{ totalRelatedRecords }}</strong> related record{{ totalRelatedRecords !== 1 ? 's' : '' }}</span>
                                            </div>
                                        </div>

                                        <div class="flex items-center p-4 rounded-lg text-sm" style="background: rgba(var(--va-danger-rgb), 0.08);">
                                            <i class="pi pi-shield mr-2 text-sm"></i>
                                            <span><strong class="text-red-500">Proceed with caution:</strong> Ensure all changes are intentional and necessary.</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </Transition>

                        <!-- Form Content -->
                        <form ref="formRef" class="flex flex-col flex-1 gap-6">
                            <!-- Model Information -->
                            <div class="flex flex-col gap-3 p-5 bg-slate-50/50 rounded-xl border border-slate-200">
                                <div>
                                    <h3 class="text-base font-semibold text-slate-900 m-0 uppercase tracking-wider mb-1">Model Details</h3>
                                    <p class="text-sm text-slate-600 m-0">Enter the basic information for your data model</p>
                                </div>
                                <div class="mt-3">
                                    <!-- Controlled Mode Alerts -->
                                    <Transition name="alert-fade">
                                        <div v-if="isControlledMode" class="flex items-center gap-3 p-4 mb-4 rounded-lg text-sm" style="background: linear-gradient(135deg, rgba(var(--va-warning-rgb), 0.1) 0%, rgba(var(--va-warning-rgb), 0.05) 100%); border-left: 3px solid var(--va-warning); color: var(--va-warning);">
                                            <i class="pi pi-shield text-sm"></i>
                                            <span>
                                                <strong>Controlled Mode:</strong> Reference model and inheritance settings are disabled to prevent breaking existing dependencies.
                                            </span>
                                        </div>
                                    </Transition>

                                    <Transition name="alert-fade">
                                        <div v-if="isControlledMode && isNameModified" class="flex items-center gap-3 p-4 mb-4 rounded-lg text-sm" style="background: linear-gradient(135deg, rgba(var(--va-danger-rgb), 0.1) 0%, rgba(var(--va-danger-rgb), 0.05) 100%); border-left: 3px solid var(--va-danger); color: var(--va-danger);">
                                            <i class="pi pi-exclamation-triangle text-sm"></i>
                                            <span>
                                                <strong>Warning:</strong> Changing the model name will automatically update all models that reference this model.
                                            </span>
                                        </div>
                                    </Transition>

                                    <!-- Form Fields -->
                                    <div class="mt-0 flex flex-col gap-6">
                                        <div class="w-full">
                                            <div class="flex flex-col gap-2">
                                                <label for="model-name" class="text-sm font-semibold text-slate-900 after:content-['_*'] after:text-red-500">Model Name</label>
                                                <InputText 
                                                    id="model-name"
                                                    v-model="localModelForm.name" 
                                                    placeholder="e.g., Sample, Experiment, Observation"
                                                    :class="{ 'p-invalid': !isModelNameValid }"
                                                    class="w-full"
                                                />
                                                <small v-if="!isModelNameValid" class="p-error">{{ nameError }}</small>
                                                <small v-else class="text-xs text-slate-500">The name of your model (e.g., sample, experiment, observation)</small>
                                            </div>
                                        </div>

                                        <div class="w-full">
                                            <div class="flex flex-col gap-2">
                                                <label for="model-description" class="text-sm font-semibold text-slate-900">Description</label>
                                                <Textarea 
                                                    id="model-description"
                                                    v-model="localModelForm.description" 
                                                    placeholder="Describe what this model represents..."
                                                    :rows="2"
                                                    :autoResize="true"
                                                    class="w-full"
                                                />
                                            </div>
                                        </div>

                                        <div v-if="existingModels.length" class="w-full">
                                            <div class="flex flex-col gap-2">
                                                <label for="reference-model" class="text-sm font-semibold text-slate-900">Reference Model</label>
                                                <Dropdown 
                                                    id="reference-model"
                                                    placeholder="Select a reference model (optional)"
                                                    v-model="localModelForm.reference_model" 
                                                    :options="existingModelsNames"
                                                    :disabled="isControlledMode"
                                                    :class="{ 'p-invalid': !isReferenceValid }"
                                                    class="w-full"
                                                    showClear
                                                />
                                                <small v-if="!isReferenceValid" class="p-error">{{ referenceError }}</small>
                                            </div>
                                        </div>

                                        <!-- Inherit ID Checkbox -->
                                        <Transition name="alert-fade">
                                            <div v-if="selectedRefModel" class="mt-2">
                                                <div class="flex items-start gap-4 p-5 rounded-xl border-2" style="background: linear-gradient(135deg, rgba(var(--va-info-rgb), 0.08) 0%, rgba(var(--va-info-rgb), 0.04) 100%); border-color: rgba(var(--va-info-rgb), 0.2);">
                                                    <i class="pi pi-sitemap text-xl" style="color: var(--p-info-color);"></i>
                                                    <div class="flex-1">
                                                        <div class="flex items-center gap-2">
                                                            <Checkbox 
                                                                :inputId="`inherit-${localModelForm.name}`"
                                                                v-model="localModelForm.inherit_reference_id" 
                                                                :disabled="isControlledMode"
                                                                :binary="true"
                                                            />
                                                            <label :for="`inherit-${localModelForm.name}`" class="font-semibold text-slate-900 flex items-center">
                                                                Inherit reference ID <Chip :label="selectedRefModel.id_format.join('_')" size="small" severity="info" class="ml-2" />
                                                            </label>
                                                        </div>
                                                        <span class="text-[0.8125rem] text-slate-600 block mt-1 ml-7">
                                                            Add {{ selectedRefModel.id_format.join('_') }} at the beginning of {{ localModelForm.name || 'this model' }}'s record identifiers
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        </Transition>
                                    </div>
                                </div>
                            </div>

                            <!-- Configure Attributes -->
                            <div class="flex flex-col gap-3 p-5 bg-slate-50/50 rounded-xl border border-slate-200">
                                <div>
                                    <h3 class="text-base font-semibold text-slate-900 m-0 uppercase tracking-wider mb-1">Configure Attributes</h3>
                                    <p class="text-sm text-slate-600 m-0">Define validation rules and constraints for each attribute</p>
                                </div>
                                <div class="mt-4">
                                    <!-- Controlled Mode Alert -->
                                    <Transition name="alert-fade">
                                        <div v-if="isControlledMode" class="flex items-center gap-3 p-4 mb-4 rounded-lg bg-amber-50 border-l-4 border-amber-500">
                                            <i class="pi pi-lock text-amber-600"></i>
                                            <span class="text-sm text-amber-800"><strong>Controlled Mode:</strong> Only descriptions can be edited</span>
                                        </div>
                                    </Transition>

                                    <!-- Types Reference - Always Visible -->
                                    <div class="mb-5">
                                        <h4 class="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                                            <i class="pi pi-info-circle text-slate-500"></i>
                                            <span>Attribute Types Reference</span>
                                        </h4>
                                        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-white rounded-lg border border-slate-200">
                                            <div v-for="type in attributeTypes" :key="type.id" class="p-3 bg-slate-50 rounded-lg border border-slate-200 hover:shadow-md hover:border-slate-300 transition-all cursor-default">
                                                <div class="flex items-center gap-2 mb-2">
                                                    <i :class="type.icon" :style="`font-size: 0.875rem; color: var(--p-${type.color}-color);`"></i>
                                                    <span class="text-sm font-semibold text-slate-900">{{ type.name }}</span>
                                                </div>
                                                <p class="text-xs text-slate-600 mb-0 leading-relaxed">{{ type.description }}</p>
                                            </div>
                                        </div>
                                    </div>

                                    <!-- Action Buttons Row: Add Attribute + TSV Upload -->
                                    <div class="mb-4">
                                        <div class="flex items-start gap-3">
                                            <Button 
                                                :disabled="isControlledMode"
                                                icon="pi pi-plus"
                                                severity="primary"
                                                @click="handleAddAttribute"
                                                label="Add New Attribute"
                                                class="flex-1"
                                            />
                                            <div class="relative flex-1">
                                                <FileUpload 
                                                    mode="basic"
                                                    :auto="false"
                                                    accept=".tsv"
                                                    :chooseLabel="'Import from TSV'"
                                                    :disabled="isControlledMode || isTsvLoading"
                                                    @select="handleTsvSelect"
                                                    class="w-full"
                                                />
                                                <div v-if="isTsvLoading" class="absolute inset-0 flex items-center justify-center bg-white/90 rounded-lg z-10">
                                                    <ProgressSpinner size="small" />
                                                </div>
                                            </div>
                                        </div>
                                        <p class="text-xs text-slate-500 mt-2 flex items-start gap-1.5">
                                            <i class="pi pi-info-circle mt-0.5"></i>
                                            <span>Import a TSV file to automatically create attributes from column headers. The first row will be used as attribute names.</span>
                                        </p>
                                    </div>

                                    <!-- Attributes List as Cards -->
                                    <div class="flex flex-col gap-4">
                                        <TransitionGroup name="list" tag="div" class="flex flex-col gap-4">
                                            <Card 
                                                v-for="(attr, index) in localModelForm.fields" 
                                                :key="`attr-${index}`"
                                                class="rounded-xl border-2 transition-all hover:shadow-lg"
                                                :class="{
                                                    'border-slate-200 bg-white': !isAttributeInvalid(attr),
                                                    'border-red-300 bg-red-50': isAttributeInvalid(attr)
                                                }"
                                            >
                                                <template #content>
                                                    <!-- Card Header -->
                                                    <div class="flex items-center justify-between mb-4 pb-4 border-b-2 border-slate-200">
                                                        <h3 class="text-base font-bold uppercase tracking-wide text-slate-900">
                                                            ATTRIBUTE {{ index + 1 }}
                                                        </h3>
                                                        <Button 
                                                            :disabled="isControlledMode"
                                                            text
                                                            icon="pi pi-trash"
                                                            severity="danger"
                                                            size="small"
                                                            @click="handleDeleteAttribute(index)"
                                                        />
                                                    </div>

                                                    <!-- Attribute Form Fields -->
                                                    <div class="flex flex-col gap-4">
                                                        <!-- Attribute Name -->
                                                        <div class="flex flex-col gap-2">
                                                            <label class="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-2">
                                                                ATTRIBUTE NAME
                                                            </label>
                                                            <InputText 
                                                                :id="`attr-name-${index}`"
                                                                :disabled="isControlledMode"
                                                                placeholder="Enter attribute name"
                                                                :modelValue="attr.key"
                                                                @update:modelValue="(v: string | undefined) => { if (v !== undefined) { attr.key = v; emitCleanAttributes(); } }"
                                                                :class="{ 'p-invalid': !isAttributeNameValid(attr, index) }"
                                                                class="w-full"
                                                            />
                                                            <small v-if="!isAttributeNameValid(attr, index)" class="p-error block mt-1">
                                                                {{ getNameError(attr, index) }}
                                                            </small>
                                                        </div>

                                                        <!-- Attribute Type and Required -->
                                                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                            <div class="flex flex-col gap-2">
                                                                <label class="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-2">
                                                                    ATTRIBUTE TYPE
                                                                </label>
                                                                <Dropdown 
                                                                    :id="`attr-type-${index}`"
                                                                    :disabled="isControlledMode"
                                                                    :modelValue="attr.type"
                                                                    @update:modelValue="(v: string | undefined) => { if (v !== undefined && (v === 'text' || v === 'number' || v === 'date' || v === 'select')) { attr.type = v; emitCleanAttributes(); } }"
                                                                    :options="typeOptions"
                                                                    class="w-full"
                                                                />
                                                            </div>

                                                            <div class="flex flex-col gap-2">
                                                                <label class="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-2">
                                                                    REQUIRED FIELD
                                                                </label>
                                                                <div class="flex items-center gap-2 pt-2">
                                                                    <Checkbox 
                                                                        :inputId="`required-${index}`"
                                                                        :disabled="isControlledMode"
                                                                        :modelValue="attr.required"
                                                                        @update:modelValue="(v: boolean) => { attr.required = v; emitCleanAttributes() }"
                                                                        :binary="true"
                                                                    />
                                                                    <label :for="`required-${index}`" class="text-sm text-slate-700 cursor-pointer">
                                                                        Required field
                                                                    </label>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <!-- Description -->
                                                        <div class="flex flex-col gap-2">
                                                            <label class="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-2">
                                                                DESCRIPTION
                                                            </label>
                                                            <Textarea 
                                                                :id="`attr-description-${index}`"
                                                                placeholder="Describe this attribute (optional)"
                                                                :modelValue="attr.description"
                                                                @update:modelValue="(v: string | undefined) => { attr.description = v || ''; emitCleanAttributes() }"
                                                                :rows="2"
                                                                :autoResize="true"
                                                                class="w-full"
                                                            />
                                                        </div>

                                                        <!-- Select Options -->
                                                        <div v-if="attr.type === 'select'" class="flex flex-col gap-2 p-4 bg-blue-50 rounded-lg border border-blue-200">
                                                            <div class="flex items-center gap-2 mb-3">
                                                                <i class="pi pi-list text-blue-600"></i>
                                                                <span class="text-sm font-semibold text-blue-900">Select Options</span>
                                                            </div>

                                                            <div class="flex items-center gap-2 mb-3">
                                                                <Checkbox 
                                                                    :inputId="`multi-${index}`"
                                                                    :disabled="isControlledMode"
                                                                    :modelValue="attr.multi"
                                                                    @update:modelValue="(v: boolean) => { attr.multi = v; emitCleanAttributes() }"
                                                                    :binary="true"
                                                                />
                                                                <label :for="`multi-${index}`" class="text-sm text-slate-700 cursor-pointer">
                                                                    Allow multiple selections
                                                                </label>
                                                            </div>
                                                            <Button 
                                                                v-if="attr.fromTSV"
                                                                :disabled="isControlledMode"
                                                                @click="importValues(attr)"
                                                                icon="pi pi-download"
                                                                size="small"
                                                                class="mb-3 w-full"
                                                                label="Import from TSV Column"
                                                            />

                                                            <div class="flex flex-col gap-2">
                                                                <label :for="`attr-options-${index}`" class="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-2">
                                                                    OPTIONS
                                                                </label>
                                                                <Textarea 
                                                                    :id="`attr-options-${index}`"
                                                                    :disabled="isControlledMode"
                                                                    placeholder="One option per line&#10;Option 1&#10;Option 2&#10;Option 3"
                                                                    :modelValue="attr.choices?.join('\n') || ''"
                                                                    @update:modelValue="(v: string) => { attr.choices = v.split('\n'); emitCleanAttributes() }"
                                                                    :rows="5"
                                                                    :autoResize="false"
                                                                    :class="{ 'p-invalid': !areOptionsValid(attr) }"
                                                                    class="w-full"
                                                                    style="max-height: 300px; overflow-y: auto; resize: vertical;"
                                                                />
                                                                <small v-if="!areOptionsValid(attr)" class="p-error block mt-1">
                                                                    Add at least one option
                                                                </small>
                                                            </div>
                                                        </div>

                                                        <!-- Regex Pattern -->
                                                        <div v-else class="flex flex-col gap-2">
                                                            <label class="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-2">
                                                                VALIDATION REGEX
                                                            </label>
                                                            <InputText 
                                                                :id="`attr-regex-${index}`"
                                                                :disabled="isControlledMode"
                                                                placeholder="Enter regex pattern (e.g., ^[A-Z0-9]+$)"
                                                                :modelValue="attr.regex"
                                                                @update:modelValue="(v: string | undefined) => { attr.regex = v || ''; emitCleanAttributes() }"
                                                                class="w-full"
                                                            />
                                                            <small class="text-slate-500 text-xs mt-1 block">
                                                                <i class="pi pi-lightbulb mr-1"></i>
                                                                Pattern to validate input format
                                                            </small>
                                                        </div>
                                                    </div>
                                                </template>
                                            </Card>
                                        </TransitionGroup>

                                        <!-- Empty State -->
                                        <Transition name="fade">
                                            <div v-if="localModelForm.fields.length === 0" class="flex flex-col items-center justify-center py-16 px-8 text-center border-2 border-dashed border-slate-300 rounded-xl bg-gradient-to-br from-slate-50 to-slate-100/50">
                                                <div class="w-20 h-20 flex items-center justify-center bg-slate-200 rounded-full mb-4">
                                                    <i class="pi pi-list text-4xl text-slate-400"></i>
                                                </div>
                                                <h3 class="text-lg font-semibold text-slate-900 mb-2">No attributes yet</h3>
                                                <p class="text-slate-600 mb-4 max-w-sm">Add your first attribute manually or import from a TSV file to get started</p>
                                            </div>
                                        </Transition>
                                    </div>
                                    <InputText style="visibility: hidden; position: absolute; width: 0; height: 0;" 
                                        :class="{ 'p-invalid': localModelForm.fields.length === 0 }"
                                        :aria-invalid="localModelForm.fields.length === 0">
                                    </InputText>
                                </div>
                            </div>

                            <!-- Model Identifier -->
                            <div v-if="localModelForm.fields.length && !hasUnnamedAttributes" class="flex flex-col gap-3 p-5 bg-slate-50/50 rounded-xl border border-slate-200">
                                <div>
                                    <h3 class="text-base font-semibold text-slate-900 m-0 uppercase tracking-wider mb-1">Identifier Mapping</h3>
                                    <p class="text-sm text-slate-600 m-0">Select which attributes will form the unique identifier for this model</p>
                                </div>
                                
                                <!-- Checkboxes in 3 columns -->
                                <div class="grid grid-cols-3 gap-4 mt-4">
                                    <div v-for="attr in availableAttributes" :key="attr" class="flex items-center gap-2">
                                        <Checkbox
                                            :inputId="`id-attr-${attr}`"
                                            :disabled="isControlledMode"
                                            :modelValue="localModelForm.id_format.includes(attr)"
                                            @update:modelValue="(checked: boolean) => { if (checked) { toggleAttribute(attr) } else { removeFromId(attr) } }"
                                            :binary="true"
                                        />
                                        <label :for="`id-attr-${attr}`" class="text-sm text-slate-700 cursor-pointer select-none">
                                            {{ attr }}
                                        </label>
                                    </div>
                                </div>

                                <!-- Selected Identifier Display -->
                                <div v-if="selectedIdentifierString" class="mt-4 p-4 bg-emerald-50 rounded-lg border-2 border-emerald-200">
                                    <div class="flex items-center gap-2">
                                        <i class="pi pi-key text-emerald-600"></i>
                                        <span class="font-semibold text-slate-900">SELECTED IDENTIFIER:</span>
                                        <span class="text-emerald-700 font-mono">{{ selectedIdentifierString }}</span>
                                    </div>
                                </div>
                            </div>

                            <!-- Placeholder when no attributes -->
                            <div v-else class="flex flex-col gap-3 p-5 bg-slate-50/50 rounded-xl border border-slate-200">
                                <div class="flex items-center gap-3 p-6 rounded-lg border-2 border-dashed text-sm text-center justify-center bg-white border-slate-300 text-slate-600">
                                    <i class="pi pi-info-circle text-base text-blue-500"></i>
                                    <span>{{ hasUnnamedAttributes ? 'Fix unnamed attributes first' : 'Add attributes first to configure the identifier' }}</span>
                                </div>
                            </div>
                        </form>

                        <!-- Actions (outside cards at bottom) -->
                        <div class="flex justify-end gap-3 shrink-0 pt-4 mt-2 border-t border-slate-200">
                            <Button 
                                outlined
                                @click="handleBack"
                                size="large"
                                label="Cancel"
                                class="min-w-[120px] md:w-auto w-full"
                            />
                            <Button 
                                severity="success"
                                icon="pi pi-check"
                                @click="submit"
                                :disabled="!isFormValid"
                                size="large"
                                :label="isEditMode ? 'Update Model' : 'Create Model'"
                                class="min-w-[120px] md:w-auto w-full"
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </Transition>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useModelStore } from '../stores/model-store'
import { useProjectStore } from '../stores/project-store'
import { useModelForm } from '../composables/useModelForm'
import { ResearchModel, ResearchFilter, EditMode } from '../data/types'
import { readTsvHeader, getColumnValues } from '../composables/tsvUtils'
import { useToast } from '../services/primevue/toast'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import Dropdown from 'primevue/dropdown'
import Checkbox from 'primevue/checkbox'
import Chip from 'primevue/chip'
import Card from 'primevue/card'
import FileUpload from 'primevue/fileupload'
import ProgressSpinner from 'primevue/progressspinner'



/*
possible modes:

    new model (if is clone we inject data and modify the name)
    edit model (here we ucheck if data is present, if so we activate controlled mode by default, users can toggle override from here)


*/
const modelStore = useModelStore()
const projectStore = useProjectStore()
const { init } = useToast()

const models = computed(() => projectStore.projectForm.models)

const {
    modelForm,
    existingModels,
    formMode,
    sourceModel,
    isControlledMode,
    isOverrideMode,
    isEditMode,
    hasDataLinked,
    hasUnnamedAttributes,
    isFormValid,
    isModelNameUnique,
    dependencies,
    totalRecords,
    totalRelatedRecords,
    submit,
    handleBack,
    toggleEditMode
} = useModelForm()

// Banner visibility - show when in override mode with data (only if there are records)
const showBanner = computed(() => {
    return isOverrideMode.value && hasDataLinked.value && (totalRecords.value > 0 || dependencies.value.length > 0)
})

// Show mode toggle when editing standalone model with records (only if there are records)
const showModeToggle = computed(() => {
    return isEditMode.value && 
           (formMode.value === 'standalone-edit-controlled' || formMode.value === 'standalone-edit-override') &&
           hasDataLinked.value
})

// Create a computed property that syncs with parent
const localModelForm = computed({
    get: () => modelForm.value,
    set: (value) => {
        // Update the modelForm through the composable
        modelForm.value = {...value}
    }
})

// ModelFormContent state
const tsvFile = ref<File | undefined>()
const isTsvLoading = ref(false)
const originalName = ref('')
const isNameModified = ref(false)

// Initialize or update the original name when either formMode or modelForm changes
watch([() => formMode.value, () => modelForm.value], ([newMode, newModel], [oldMode, oldModel]) => {
    if (newModel && typeof newModel === 'object' && 'name' in newModel) {
        originalName.value = newModel.name
        isNameModified.value = false
    }
}, { immediate: true, deep: true })

watch(() => modelForm.value?.name, (newVal, oldVal) => {
    if (isControlledMode.value && oldVal && originalName.value) {
        isNameModified.value = newVal !== originalName.value
    }
})

const initAttribute: ResearchFilter = {
    type: 'text',
    description: '',
    choices: [],
    key: '',
    required: false
}

// Model Information computed properties
const existingModelsNames = computed(() => existingModels.value.map(({ name }) => name))
const selectedRefModel = computed(() => existingModels.value.find(m => m.name === localModelForm.value.reference_model))

const isModelNameValid = computed(() => {
    const name = localModelForm.value.name
    return name.length >= 3 && isModelNameUnique.value
})

const nameError = computed(() => {
    const name = localModelForm.value.name
    if (name.length < 3) return 'Name must be at least 3 characters'
    if (!isModelNameUnique.value) return 'This model name already exists in this project'
    return ''
})

const isReferenceValid = computed(() => {
    const ref = localModelForm.value.reference_model
    return !ref || existingModelsNames.value.includes(ref)
})

const referenceError = computed(() => {
    const ref = localModelForm.value.reference_model
    if (ref && !existingModelsNames.value.includes(ref)) return 'Reference model is not present'
    return ''
})

// Import Attributes functions
async function handleTsvSelect(event: any) {
    const file = event.files[0]
    if (file) {
        tsvFile.value = file
        await parseColumns()
    }
}

async function parseColumns() {
    if (tsvFile.value) {
        try {
            isTsvLoading.value = true
            const columns = await readTsvHeader(tsvFile.value)
            const mappedAttributes = columns.map(c => {
                const attr = { ...initAttribute }
                attr.fromTSV = true
                attr.key = c
                attr.tsvKey = c
                return attr
            })
            const currentFields = [...localModelForm.value.fields]
            localModelForm.value = {
                ...localModelForm.value,
                fields: [...currentFields, ...mappedAttributes]
            }
        } catch (error) {
            console.error('Error parsing TSV:', error)
        } finally {
            isTsvLoading.value = false
        }
    }
}

// Attributes List functions
const typeOptions = ['text', 'number', 'date', 'select']

function emitCleanAttributes() {
    const mappedValues = localModelForm.value.fields.map((attr: any) => {
        const { fromTSV, tsvKey, ...otherFields } = attr
        const cleanedAttr: any = { ...otherFields }
        
        // Preserve fromTSV and tsvKey properties if they exist
        if (fromTSV !== undefined) {
            cleanedAttr.fromTSV = fromTSV
        }
        if (tsvKey !== undefined) {
            cleanedAttr.tsvKey = tsvKey
        }
        
        // Clean up select choices
        if (cleanedAttr.type === 'select' && cleanedAttr.choices) {
            cleanedAttr.choices = cleanedAttr.choices.filter((c: string) => c.trim())
        }
        
        return cleanedAttr
    })
    localModelForm.value = {
        ...localModelForm.value,
        fields: mappedValues
    }
}

function isAttributeInvalid(attr: ResearchFilter): boolean {
    if (!attr.key || attr.key.trim() === '') {
        return true
    }
    if (attr.type === 'select' && (!attr.choices || attr.choices.filter(c => c.trim()).length === 0)) {
        return true
    }
    return false
}

function isDuplicated(key: string, currentIndex: number): boolean {
    return localModelForm.value.fields.some((attr, index) => attr.key === key && index !== currentIndex)
}

function isAttributeNameValid(attr: ResearchFilter, index: number): boolean {
    const key = attr.key
    if (!key || !key.trim()) return false
    if (key.toLowerCase() === 'id') return false
    if (isDuplicated(key, index)) return false
    return true
}

function getNameError(attr: ResearchFilter, index: number): string {
    const key = attr.key
    if (!key || !key.trim()) return 'Name is required'
    if (key.toLowerCase() === 'id') return 'ID is reserved'
    if (isDuplicated(key, index)) return 'Name already exists'
    return ''
}

function areOptionsValid(attr: ResearchFilter): boolean {
    if (attr.type !== 'select') return true
    return !!(attr.choices && attr.choices.filter(c => c.trim()).length > 0)
}

function handleAddAttribute() {
    const newAttribute = { ...initAttribute }
    localModelForm.value = {
        ...localModelForm.value,
        fields: [...localModelForm.value.fields, newAttribute]
    }
}

function handleDeleteAttribute(index: number) {
    const fields = [...localModelForm.value.fields]
    fields.splice(index, 1)
    localModelForm.value = {
        ...localModelForm.value,
        fields
    }
}

async function importValues(attribute: ResearchFilter) {
    if (!tsvFile.value) return
    try {
        isTsvLoading.value = true
        const { tsvKey, key } = attribute
        const column = tsvKey ?? key
        attribute.choices = await getColumnValues(tsvFile.value, column)
        emitCleanAttributes()
    } catch (error) {
        init({ message: error as string, color: 'danger' })
    } finally {
        isTsvLoading.value = false
    }
}

const attributeTypes = [
    {
        id: 'text',
        name: 'Text',
        icon: 'pi-align-left',
        color: 'primary',
        description: 'Free text for any string value'
    },
    {
        id: 'date',
        name: 'Date',
        icon: 'pi-calendar',
        color: 'success',
        description: 'ISO dates (YYYY-MM-DD)'
    },
    {
        id: 'number',
        name: 'Number',
        icon: 'pi-hashtag',
        color: 'warning',
        description: 'Integers or decimals'
    },
    {
        id: 'select',
        name: 'Select',
        icon: 'pi-list',
        color: 'info',
        description: 'Dropdown with predefined options'
    }
]

// Identifier functions
const availableAttributes = computed(() => localModelForm.value.fields.map(f => f.key).filter(Boolean))
const duplicatedRefModelIdFields = computed(() => sourceModel.value?.id_format?.filter(f => availableAttributes.value.includes(f)))

// Computed property for selected identifier string
const selectedIdentifierString = computed(() => {
    const parts: string[] = []
    
    // Add reference model id_format if inherit_reference_id is true
    if (localModelForm.value.inherit_reference_id && sourceModel.value?.id_format?.length) {
        parts.push(...sourceModel.value.id_format)
    }
    
    // Add current model's id_format
    if (localModelForm.value.id_format.length > 0) {
        parts.push(...localModelForm.value.id_format)
    }
    
    return parts.length > 0 ? parts.join(' + ') : ''
})

function toggleAttribute(attr: string) {
    const currentIdFormat = localModelForm.value.id_format
    if (currentIdFormat.includes(attr)) {
        localModelForm.value = {
            ...localModelForm.value,
            id_format: currentIdFormat.filter(f => f !== attr)
        }
    } else {
        localModelForm.value = {
            ...localModelForm.value,
            id_format: [...currentIdFormat, attr]
        }
    }
}

function removeFromId(attr: string) {
    localModelForm.value = {
        ...localModelForm.value,
        id_format: localModelForm.value.id_format.filter(f => f !== attr)
    }
}

function getModelName(): string {
    if (modelStore.editingModelIndex === null) return 'Model'
    const model = models.value[modelStore.editingModelIndex]
    return model?.name || 'Model'
}

function closeSidebar() {
    modelStore.closeModelFormSidebar()
    projectStore.selectedModel = undefined
}
</script>

<style scoped>
/* Custom styles that require CSS variables or complex gradients */

/* Sidebar Slide Transition */
.sidebar-slide-enter-active {
    transition: all 0.3s ease-out;
}

.sidebar-slide-leave-active {
    transition: all 0.3s ease-in;
}

.sidebar-slide-enter-from {
    opacity: 0;
}

.sidebar-slide-enter-from > div {
    transform: translateX(100%);
}

.sidebar-slide-enter-to {
    opacity: 1;
}

.sidebar-slide-enter-to > div {
    transform: translateX(0);
}

.sidebar-slide-leave-from {
    opacity: 1;
}

.sidebar-slide-leave-from > div {
    transform: translateX(0);
}

.sidebar-slide-leave-to {
    opacity: 0;
}

.sidebar-slide-leave-to > div {
    transform: translateX(100%);
}


/* Transitions */
.alert-fade-enter-active,
.alert-fade-leave-active,
.fade-enter-active,
.fade-leave-active {
    transition: all 0.3s ease;
}

.alert-fade-enter-from,
.alert-fade-leave-to,
.fade-enter-from,
.fade-leave-to {
    opacity: 0;
    transform: translateY(-10px);
}


.list-move,
.list-enter-active,
.list-leave-active {
    transition: all 0.3s ease;
}

.list-enter-from {
    opacity: 0;
    transform: translateY(10px);
}

.list-leave-to {
    opacity: 0;
    transform: scale(0.95);
}

.list-leave-active {
    position: absolute;
    width: calc(100% - 2rem);
}

.slide-fade-enter-active,
.slide-fade-leave-active {
    transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.slide-fade-enter-from {
    opacity: 0;
    transform: translateX(20px);
}

.slide-fade-leave-to {
    opacity: 0;
    transform: translateX(-20px);
}

/* Responsive adjustments */
@media (max-width: 768px) {
    .grid-cols-\[repeat\(auto-fill\2c minmax\(140px\2c 1fr\)\)\] {
        grid-template-columns: 1fr;
    }
}

/* Ensure select options textarea is scrollable */
:deep(textarea[id^="attr-options-"]) {
    max-height: 300px !important;
    overflow-y: auto !important;
    resize: vertical;
}
</style>

