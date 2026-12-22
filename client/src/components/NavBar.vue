<template>
    <nav class="custom-navbar">
        <div class="navbar-container">
            <!-- Left Section -->
            <div class="navbar-left">
                <router-link :to="{ name: 'home' }" class="brand-section">
                    <i class="pi pi-home brand-icon"></i>
                    <span class="brand-title">Scientry</span>
                </router-link>

                <!-- Breadcrumbs - positioned immediately after logo -->
                <nav v-if="breadcrumbs.length > 0" class="breadcrumbs" aria-label="Breadcrumb">
                    <ol class="breadcrumb-list">
                        <li v-for="(crumb, index) in breadcrumbs" :key="index" class="breadcrumb-item">
                            <router-link 
                                v-if="crumb.to && index < breadcrumbs.length - 1" 
                                :to="crumb.to"
                                class="breadcrumb-link"
                            >
                                {{ crumb.label }}
                            </router-link>
                            <span v-else class="breadcrumb-current">{{ crumb.label }}</span>
                            <i 
                                v-if="index < breadcrumbs.length - 1" 
                                class="pi pi-chevron-right breadcrumb-separator"
                            />
                        </li>
                    </ol>
                </nav>

                <Button 
                    v-if="smDown" 
                    :icon="sidebarToggleIcon"
                    text
                    rounded
                    size="large"
                    @click="globalStore.toggleSidebar"
                    class="sidebar-toggle-btn"
                    :aria-label="globalStore.isSidebarVisible ? 'Hide sidebar' : 'Show sidebar'"
                />
            </div>

            <!-- Right Section -->
            <div class="navbar-right">
                <a href="https://github.com/emiliorighi/lims/issues/new" target="_blank" class="nav-icon-btn"
                    title="Report an issue">
                    <i class="pi pi-github"></i>
                </a>

                <router-link :to="{ name: 'docs' }" class="nav-icon-btn" title="Documentation">
                    <i class="pi pi-question-circle"></i>
                </router-link>

                <Button 
                    class="theme-toggle-btn"
                    text
                    rounded
                    @click="toggleTheme"
                    :title="switchValue === 'light' ? 'Switch to dark mode' : 'Switch to light mode'"
                    :aria-label="switchValue === 'light' ? 'Switch to dark mode' : 'Switch to light mode'"
                >
                    <i v-if="switchValue === 'light'" class="pi pi-moon"></i>
                    <i v-else class="pi pi-sun"></i>
                </Button>

                <div class="user-profile">
                    <i class="pi pi-user user-icon"></i>
                    <span class="user-name">{{ globalStore.user.name }}</span>
                    <Button 
                        v-if="globalStore.isAuthenticated" 
                        @click="logout" 
                        icon="pi pi-sign-out"
                        text
                        rounded
                        class="logout-btn"
                        title="Logout"
                    />
                    <router-link v-else :to="{ name: 'login' }" class="logout-btn-link" title="Login">
                        <i class="pi pi-sign-in"></i>
                    </router-link>
                </div>
            </div>
        </div>
    </nav>
</template>

<script setup lang="ts">
import Button from 'primevue/button'
import { useColors } from '../services/primevue/colors'
import { useGlobalStore } from "../stores/global-store"
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Theme } from '../data/types'
import { useBreakpoints } from '../composables'

const globalStore = useGlobalStore()
const { currentPresetName } = useColors()
const router = useRouter()
const { smDown } = useBreakpoints()

// Breadcrumbs from global store
const breadcrumbs = computed(() => globalStore.breadcrumbs || [])
const sidebarToggleIcon = computed(() => globalStore.isSidebarVisible ? 'pi pi-times' : 'pi pi-bars')

onMounted(async () => {
    globalStore.loadThemeLocalStorage()
})

const switchValue = computed({
    get() { return currentPresetName.value as Theme },
    set(value: Theme) {
        globalStore.setTheme(value)
    }
})

function toggleTheme() {
    const newTheme = switchValue.value === 'light' ? 'dark' : 'light'
    globalStore.setTheme(newTheme)
}

async function logout() {
    await globalStore.logout()
    router.push({ name: 'login' })
}
</script>

<style scoped>

/* Custom Navigation Bar */
.custom-navbar {
    height: 64px;
    background: var(--p-surface-0);
    border-bottom: 1px solid var(--p-border-color);
    z-index: 1000;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.1);
    backdrop-filter: blur(10px);
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
}

.navbar-container {
    display: flex;
    justify-content: space-between;
    align-items: center;
    height: 100%;
    padding: 0 2rem;
    max-width: 100%;
}

.navbar-left {
    display: flex;
    align-items: center;
    gap: 1.5rem;
    flex: 1;
    min-width: 0;
}

.brand-section {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    text-decoration: none;
    color: var(--p-text-color);
    font-weight: 700;
    transition: all 0.3s ease;
}

.brand-section:hover {
    transform: translateY(-1px);
}

.brand-icon {
    font-size: 1.25rem;
    color: var(--p-primary-color);
    transition: color 0.3s ease;
}

.brand-title {
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--p-text-color);
    letter-spacing: -0.25px;
    transition: color 0.3s ease;
}

/* Breadcrumbs */
.breadcrumbs {
    display: flex;
    align-items: center;
}

.breadcrumb-list {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    list-style: none;
    margin: 0;
    padding: 0;
}

.breadcrumb-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.breadcrumb-link {
    color: var(--p-text-muted-color);
    text-decoration: none;
    font-size: 0.875rem;
    font-weight: 500;
    transition: all 0.2s ease;
    padding: 0.25rem 0.5rem;
    border-radius: 6px;
}

.breadcrumb-link:hover {
    color: var(--p-primary-color);
    background: var(--p-surface-100);
}

.breadcrumb-current {
    color: var(--p-text-color);
    font-size: 0.875rem;
    font-weight: 600;
}

.breadcrumb-separator {
    color: var(--p-text-muted-color);
    opacity: 0.5;
    font-size: 0.75rem;
}

/* Right Section */
.navbar-right {
    display: flex;
    align-items: center;
    gap: 1rem;
}

.nav-icon-btn,
.theme-toggle-btn {
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
    color: var(--p-text-color);
    background: transparent;
    border: none;
    cursor: pointer;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    text-decoration: none;
    position: relative;
}

.nav-icon-btn:hover,
.theme-toggle-btn:hover {
    background: var(--p-surface-100);
    color: var(--p-primary-color);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.nav-icon-btn:active,
.theme-toggle-btn:active {
    transform: translateY(0);
}

.nav-icon-btn i,
.theme-toggle-btn i {
    font-size: 1.25rem;
    transition: transform 0.3s ease;
}

.theme-toggle-btn:hover i {
    transform: rotate(15deg) scale(1.1);
}

.sidebar-toggle-btn {
    width: 40px;
    height: 40px;
}

.user-profile {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 1rem;
    background: var(--p-surface-100);
    border-radius: 10px;
    border: 1px solid var(--p-border-color);
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.user-profile:hover {
    background: var(--p-surface-200);
    border-color: var(--p-primary-color);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.user-icon {
    font-size: 1.25rem;
    color: var(--p-text-muted-color);
    flex-shrink: 0;
}

.user-name {
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--p-text-color);
}

.logout-btn {
    width: 32px;
    height: 32px;
    padding: 0;
}

.logout-btn-link {
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: transparent;
    border: none;
    color: var(--p-text-muted-color);
    cursor: pointer;
    transition: all 0.3s ease;
    text-decoration: none;
}

.logout-btn-link:hover {
    background: var(--p-surface-200);
    color: var(--p-primary-color);
}

.logout-btn-link i {
    font-size: 1.125rem;
}

@media (max-width: 768px) {
    .navbar-container {
        padding: 0 1rem;
    }

    .navbar-left {
        gap: 0.75rem;
    }

    .user-name {
        display: none;
    }

    .breadcrumbs {
        display: none;
    }
}

@media (max-width: 480px) {
    .custom-navbar {
        height: 56px;
    }

    .navbar-right {
        gap: 0.5rem;
    }

    .nav-icon-btn,
    .theme-toggle {
        width: 36px;
        height: 36px;
    }

}

/* Dark mode adjustments */
:deep(.dark-mode) .custom-navbar {
    background: var(--p-surface-0);
    border-bottom-color: var(--p-border-color);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3), 0 1px 2px rgba(0, 0, 0, 0.2);
}

:deep(.dark-mode) .user-profile {
    background: var(--p-surface-100);
    border-color: var(--p-border-color);
}

:deep(.dark-mode) .user-profile:hover {
    background: var(--p-surface-200);
    border-color: var(--p-primary-color);
}
</style>