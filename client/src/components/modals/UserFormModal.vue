<template>
    <Dialog 
        v-model:visible="userStore.showForm" 
        :modal="true"
        :closable="true"
        :dismissableMask="true"
        :style="{ width: '40rem' }"
        :breakpoints="{ '960px': '75vw', '640px': '90vw' }"
    >
        <template #header>
            <div class="modal-header-content">
                <div class="header-icon">
                    <i :class="nameToUpdate ? 'pi pi-user-edit' : 'pi pi-user-plus'" style="font-size: 1.5rem;"></i>
                </div>
                <div class="header-text">
                    <h3 class="va-h3 mb-1">{{ title }}</h3>
                    <p class="va-text-secondary mb-0">{{ nameToUpdate ? 'Update user information' : 'Create a new user account' }}</p>
                </div>
            </div>
        </template>
        
        <div class="layout va-gutter-5">
            <form ref="userForm">
                <!-- Credentials Card -->
                <Card class="section-card">
                    <template #content>
                        <div class="section-header mb-3">
                            <i class="pi pi-key" style="font-size: 0.875rem; color: var(--p-primary-color);"></i>
                            <span class="section-title">Credentials</span>
                        </div>
                        <div class="row align-end">
                            <div v-if="!nameToUpdate" class="flex lg12 md12 sm12 xs12">
                                <DebounceInput 
                                    :loading="isInputLoading" 
                                    @change="validateUsername"
                                    :parent-model="userStore.userForm.name" 
                                    placeholder="Enter username"
                                    :rules="nameRules"
                                />
                            </div>
                            <div class="flex lg12 md12 sm12 xs12">
                                <div class="form-field">
                                    <label for="password" class="form-label">Password</label>
                                    <span class="p-input-icon-left" style="width: 100%;">
                                        <i class="pi pi-lock" />
                                        <Password 
                                            id="password"
                                            v-model="userStore.userForm.password" 
                                            placeholder="Enter password" 
                                            :class="{ 'p-invalid': !isPasswordValid }"
                                            :toggleMask="true"
                                            :feedback="false"
                                            inputClass="w-full"
                                        />
                                    </span>
                                    <small v-if="!isPasswordValid" class="p-error">Password is mandatory</small>
                                </div>
                            </div>
                        </div>
                    </template>
                </Card>

                <!-- Role Card -->
                <Card class="section-card">
                    <template #content>
                        <div class="section-header mb-3">
                            <i class="pi pi-shield" style="font-size: 0.875rem; color: var(--p-info-color);"></i>
                            <span class="section-title">Role</span>
                        </div>
                        <div class="radio-group">
                            <div v-for="role in availableRoles" :key="role" class="radio-option">
                                <RadioButton 
                                    :inputId="`role-${role}`"
                                    v-model="userStore.userForm.role" 
                                    :value="role"
                                />
                                <label :for="`role-${role}`" class="radio-label">{{ role }}</label>
                            </div>
                        </div>
                    </template>
                </Card>

                <!-- Projects Card -->
                <Card v-if="userStore.userForm.role !== 'admin'" class="section-card">
                    <template #content>
                        <div class="section-header mb-3">
                            <i class="pi pi-folder" style="font-size: 0.875rem; color: var(--p-success-color);"></i>
                            <span class="section-title">Project Access</span>
                        </div>
                        <MultiSelect 
                            v-model="userStore.userForm.projects" 
                            :options="projects"
                            placeholder="Select projects"
                            class="w-full"
                            display="chip"
                        />
                    </template>
                </Card>
            </form>
        </div>

        <template #footer>
            <div class="modal-footer">
                <Button 
                    @click="userStore.showForm = false"
                    severity="secondary"
                    outlined
                    label="Cancel"
                />
                <Button 
                    :loading="isLoading" 
                    @click="submit"
                    severity="primary"
                    :icon="nameToUpdate ? 'pi pi-save' : 'pi pi-plus'"
                    :label="nameToUpdate ? 'Update User' : 'Create User'"
                />
            </div>
        </template>
    </Dialog>
</template>
<script setup lang="ts">
import { AxiosError } from 'axios';
import { computed, onMounted, ref } from 'vue';
import { useToast } from '../../services/primevue/toast';
import { useForm } from '../../services/primevue/form';
import { useUserStore } from '../../stores/user-store'
import ProjectService from '../../services/clients/ProjectService'
import AuthService from '../../services/clients/AuthService'
import DebounceInput from '../inputs/DebounceInput.vue';
import { useGlobalStore } from '../../stores/global-store';
import Password from 'primevue/password';
import RadioButton from 'primevue/radiobutton';
import MultiSelect from 'primevue/multiselect';
import Card from 'primevue/card';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';

const { init } = useToast()
const userStore = useUserStore()
const { formRef, validate } = useForm()
const userForm = formRef
const gStore = useGlobalStore()
const role = computed(() => gStore.user.role)
const availableRoles = computed(() => role.value === 'project_manager' ? ['data_manager', 'researcher'] : ['project_manager', 'data_manager', 'researcher', 'admin'])
const nameToUpdate = computed(() => userStore.nameToUpdate)
const title = computed(() => userStore.nameToUpdate ? `Updating ${nameToUpdate.value}` : 'User form')
const projects = ref<string[]>([])
const selectLoading = ref(false)
const nameAlreadyExists = ref(false)
const isLoading = ref(false)
const isInputLoading = ref(false)
const projectName = ref('')
const limit = 10000
// Computed Properties
const nameRules = computed(() => {
    return [(v: string) => v.length > 0 || 'Name is mandatory', (v: string) =>
        !nameAlreadyExists.value || `User name already exists`]
})

const passwordRules = computed(() => {
    return [(v: string) => v.length > 0 || 'Password is mandatory']
})

const isPasswordValid = computed(() => {
    return userStore.userForm.password.length > 0
})

onMounted(async () => {
    if (nameToUpdate.value) projects.value = [...userStore.userForm.projects]
    await handleSearch(projectName.value)
})

async function validateUsername(name: string) {
    userStore.userForm.name = name
    try {
        isInputLoading.value = true
        const { data } = await AuthService.getUser(name)
        nameAlreadyExists.value = true
    } catch (error) {
        const axiosError = error as AxiosError;
        if (axiosError.response && axiosError.response.status === 404) {
            // set project id
            nameAlreadyExists.value = false
        } else {
            console.error('Error fetching:', error);
            init({ message: 'Error fetching: ' + error, color: 'danger' })
        }
    } finally {
        isInputLoading.value = false
    }
}

async function handleSearch(query: string) {
    selectLoading.value = true;
    try {
        const { data } = role.value === 'admin' ? await ProjectService.getProjects({ filter: query, archived: 'false', limit: limit }) : await ProjectService.getUserProjects(gStore.user.name, { filter: query, archived: 'false', limit: limit  });
        projects.value = [...data.data.map((i: any) => i.project_id)]
    } catch (error) {
        handleError(error, 'Error fetching projects');
    } finally {
        selectLoading.value = false;
    }
}

async function submit() {
    if (!validate()) return;
    userStore.isLoading = true;

    const { projects, role } = userStore.userForm
    try {
        const response = nameToUpdate.value
            ? await AuthService.updateUser(nameToUpdate.value, { projects, role })
            : await AuthService.createUser(userStore.userForm);

        userStore.toast({
            color: 'success',
            message: Array.isArray(response.data)
                ? response.data.join(', ')
                : ` ${nameToUpdate.value ? `${nameToUpdate.value} edited` : 'created'} successfully`,
        });

        resetForm();
    } catch (error) {
        handleError(error, 'Error saving item');
    } finally {
        userStore.isLoading = false;
    }
}

function handleError(error: any, defaultMessage: string) {
    console.error(defaultMessage, error);
    const message = error instanceof AxiosError ? error.response?.data?.message || defaultMessage : defaultMessage;
    userStore.toast({ color: 'danger', message });
}

async function resetForm() {
    userStore.resetUserForm();
    userStore.resetSearchForm()
    userStore.showForm = false;
    await userStore.fetchUsers({})
}
</script>

<style scoped>
.modal-header-content {
    display: flex;
    align-items: center;
    gap: 1rem;
}

.header-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    background: linear-gradient(135deg, rgba(var(--va-primary-rgb), 0.15) 0%, rgba(var(--va-primary-rgb), 0.1) 100%);
    border-radius: 12px;
}

.header-text h3 {
    margin: 0;
}

.section-card {
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
    margin-bottom: 1rem;
}

.section-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.section-title {
    font-size: 1rem;
    font-weight: 600;
    color: var(--p-text-color);
}

.form-field {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}

.form-label {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--p-text-color);
}

.radio-group {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
}

.radio-option {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.radio-label {
    font-size: 0.9375rem;
    color: var(--p-text-color);
    cursor: pointer;
}

.modal-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
}

@media (max-width: 480px) {
    .modal-header-content {
        flex-direction: column;
        align-items: flex-start;
    }

    .header-icon {
        width: 48px;
        height: 48px;
    }

    .modal-footer {
        flex-direction: column-reverse;
        gap: 0.75rem;
    }

    .modal-footer button {
        width: 100%;
    }
}
</style>
