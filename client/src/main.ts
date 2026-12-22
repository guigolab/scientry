import { createApp } from 'vue'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'
import { createPinia } from 'pinia'
import router from './router'
import { primevueGlobalConfig } from './services/primevue'
import App from './App.vue'
import 'vue-files-preview/lib/style.css'
import 'primeicons/primeicons.css'
import '@primeuix/themes/aura'
import './scss/global.css'

const app = createApp(App)

// Create Pinia instance directly - stores load on-demand when used
app.use(createPinia())
app.use(router)

// Initialize PrimeVue with custom theme configuration (must be before ToastService)
app.use(PrimeVue, primevueGlobalConfig)

// Install ToastService and ConfirmationService after PrimeVue
app.use(ToastService)
app.use(ConfirmationService)

app.mount('#app')
