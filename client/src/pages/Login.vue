<template>
  <div class="login-layout">
    <div class="login-container">
      <h1 class="login-title">Login</h1>
      <Card>
        <template #content>
          <form @submit.prevent="handleSubmit" class="login-form">
            <div class="form-field">
              <label for="username" class="form-label">Username</label>
              <InputText
                id="username"
                v-model="name"
                placeholder="Enter your username"
                class="w-full"
                :disabled="isLoading"
                autocomplete="username"
              />
            </div>
            
            <div class="form-field">
              <label for="password" class="form-label">Password</label>
              <Password
                id="password"
                v-model="password"
                placeholder="Enter your password"
                class="w-full"
                :disabled="isLoading"
                :toggleMask="true"
                :feedback="false"
                autocomplete="current-password"
                inputClass="w-full"
              />
            </div>
            
            <Button
              type="submit"
              label="Login"
              :disabled="!name || !password || isLoading"
              :loading="isLoading"
              class="w-full login-button"
            />
          </form>
        </template>
      </Card>
    </div>
  </div>
</template>
<script setup lang="ts">
import { useGlobalStore } from '../stores/global-store'
import { useToast } from '../services/primevue/toast'
import Card from 'primevue/card'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import Button from 'primevue/button'
import { useRouter } from 'vue-router'
import { ref, nextTick } from 'vue'

const router = useRouter()
const GlobalStore = useGlobalStore()
const { init: showToast } = useToast()

const name = ref('')
const password = ref('')
const isLoading = ref(false)

async function handleSubmit() {
  isLoading.value = true
  try {
    await GlobalStore.login(name.value, password.value)
    if (GlobalStore.isAuthenticated) {
      // Show toast before navigation while component is still mounted
      showToast({ message: `Welcome ${GlobalStore.user.name}!`, color: 'success' })
      // Small delay to ensure toast is shown before navigation
      await new Promise(resolve => setTimeout(resolve, 100))
      await router.push({ name: 'home' })
    }
  } catch (error) {
    // Error handling is done in the store, but we can show a toast here too if needed
    console.error('Login error:', error)
  } finally {
    isLoading.value = false
  }
}
</script>
<style scoped>
.login-layout {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background: var(--p-surface-50);
  padding: 2rem;
}

.login-container {
  width: 100%;
  max-width: 400px;
}

.login-title {
  font-size: 2rem;
  font-weight: 700;
  color: var(--p-text-color);
  margin-bottom: 2rem;
  text-align: center;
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

.login-button {
  margin-top: 0.5rem;
}

:deep(.p-card) {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

:deep(.p-card-body) {
  padding: 2rem;
}

:deep(.p-inputtext),
:deep(.p-password-input) {
  width: 100%;
}

/* Responsive */
@media (max-width: 480px) {
  .login-layout {
    padding: 1rem;
  }

  .login-title {
    font-size: 1.75rem;
    margin-bottom: 1.5rem;
  }

  :deep(.p-card-body) {
    padding: 1.5rem;
  }
}
</style>
