<template>
    <Dialog 
        v-model:visible="gStore.showLoginModal" 
        :modal="true"
        :closable="false"
        :dismissableMask="false"
        :style="{ width: '32rem' }"
        :breakpoints="{ '960px': '75vw', '640px': '90vw' }"
    >
        <template #header>
            <div class="modal-header-content">
                <div class="header-icon">
                    <i class="pi pi-lock" style="font-size: 1.5rem;"></i>
                </div>
                <div class="header-text">
                    <h3 class="va-h3 mb-1">Welcome Back</h3>
                    <p class="va-text-secondary mb-0">Sign in to continue to Scientry</p>
                </div>
            </div>
        </template>

        <form @submit.prevent="login" ref="loginForm">
            <Card class="login-card">
                <template #content>
                    <div class="login-form">
                        <div class="form-field">
                            <label for="username" class="form-label">Username</label>
                            <span class="p-input-icon-left" style="width: 100%;">
                                <i class="pi pi-user" />
                                <InputText 
                                    id="username"
                                    v-model="username" 
                                    placeholder="Enter your username" 
                                    :class="{ 'p-invalid': !username }"
                                    class="w-full"
                                />
                            </span>
                            <small v-if="!username" class="p-error">Required</small>
                        </div>
                        <div class="form-field">
                            <label for="password" class="form-label">Password</label>
                            <span class="p-input-icon-left" style="width: 100%;">
                                <i class="pi pi-lock" />
                                <Password 
                                    id="password"
                                    v-model="password" 
                                    placeholder="Enter your password" 
                                    :class="{ 'p-invalid': !password }"
                                    :toggleMask="true"
                                    :feedback="false"
                                    inputClass="w-full"
                                />
                            </span>
                            <small v-if="!password" class="p-error">Required</small>
                        </div>
                        <div class="form-field">
                            <Button 
                                type="submit" 
                                label="Sign In"
                                icon="pi pi-sign-in"
                                class="w-full"
                                :disabled="!username || !password"
                            />
                        </div>
                    </div>
                </template>
            </Card>
        </form>
    </Dialog>
</template>

<script setup lang="ts">
import { useForm } from '../../services/primevue/form';
import { useGlobalStore } from '../../stores/global-store';
import { ref } from 'vue';
import InputText from 'primevue/inputtext';
import Password from 'primevue/password';
import Button from 'primevue/button';
import Card from 'primevue/card';
import Dialog from 'primevue/dialog';

const gStore = useGlobalStore()

const rules = {
    required: (value: string) => !!value || 'Required',
}

const { formRef, validate } = useForm()
const loginForm = formRef
const username = ref('')
const password = ref('')

const login = async () => {
    if(!validate()) return
    try {
        await gStore.login(username.value, password.value)
        gStore.toggleLoginModal()
    } catch (error) {
        console.error(error)
        gStore.toast({ message: 'Bad user or password', color: 'danger' })
    }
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

.login-card {
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
}

.login-form {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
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

@media (max-width: 480px) {
    .modal-header-content {
        flex-direction: column;
        align-items: flex-start;
    }

    .header-icon {
        width: 48px;
        height: 48px;
    }
}
</style>
