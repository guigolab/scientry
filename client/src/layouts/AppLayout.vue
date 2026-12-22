<template>
  <div class="app-layout">
    <NavBar />

    <div class="layout-shell">
      <div class="sidebar-backdrop" v-if="smDown && globalStore.isSidebarVisible" @click="globalStore.toggleSidebar" />

      <!-- <aside class="custom-sidebar" :class="sidebarClasses">
        <nav class="sidebar-nav">
          <router-link v-for="option in navigationOptions" :key="option.value" :to="{ name: option.route }"
            class="nav-item" :class="{ 'active': isRouteActive(option.route) }">
            <i :class="[getIconClass(option.icon), 'nav-icon']"></i>
            <div class="nav-content">
              <span class="nav-title">{{ option.text }}</span>
              <span class="nav-description">{{ option.description }}</span>
            </div>
          </router-link>
        </nav>
      </aside>

        <PageHeader v-if="pageHeader.title" :title="pageHeader.title" :icon="pageHeader.icon"
          :description="pageHeader.description" :variant="pageHeader.variant" :badges="pageHeader.badges">
          <template v-if="$slots.headerActions || hasHeaderActions" #actions>
            <slot name="headerActions">
              <Button 
                v-if="routeName === 'projects' && (isAdmin || isProjectManager)" 
                @click="handleProjectAction"
                icon="pi pi-plus" 
                severity="success"
                label="New Project"
              />
              <Button 
                v-else-if="routeName === 'users' && (isAdmin || isProjectManager)" 
                @click="handleUserAction"
                icon="pi pi-plus" 
                severity="success"
                label="New User"
              />
            </slot>
          </template>
</PageHeader> -->
      <main class="layout-content m-auto" :class="{ 'content-full': smDown }">

        <router-view v-slot="{ Component }">
          <Transition name="page-fade" mode="out-in">
            <component :is="Component" />
          </Transition>
        </router-view>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import Button from 'primevue/button'
import { useGlobalStore } from "../stores/global-store"
import { useProjectStore } from "../stores/project-store"
import { useUserStore } from "../stores/user-store"
import { computed, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { PageHeader } from '../components/layout'
import { useBreakpoints } from '../composables'
import NavBar from '../components/NavBar.vue'
import { getPrimeIcon } from '../services/primevue/icon-mapping'

// Initialize custom breakpoint composable
const { smDown } = useBreakpoints()

const globalStore = useGlobalStore()
const projectStore = useProjectStore()
const userStore = useUserStore()
const router = useRouter()
const route = useRoute()

// Role checks
const isAdmin = computed(() => globalStore.user.role === 'admin')
const isProjectManager = computed(() => globalStore.user.role === 'project_manager')
const routeName = computed(() => route.name as string)

const sidebarClasses = computed(() => ({
  'sidebar-overlay': smDown.value,
  'sidebar-hidden': smDown.value && !globalStore.isSidebarVisible,
}))

watch(
  () => smDown.value,
  (value) => {
    if (!value && !globalStore.isSidebarVisible) {
      globalStore.isSidebarVisible = true
    }
  },
  { immediate: true }
)

// Check if current route has header actions
const hasHeaderActions = computed(() => {
  return (routeName.value === 'projects' || routeName.value === 'users') &&
    (isAdmin.value || isProjectManager.value)
})

// Dynamic page header based on route
const pageHeader = computed(() => {
  const routeName = route.name as string

  // Map routes to header configurations
  const headerConfig: Record<string, any> = {
    'home': {
      title: 'Dashboard',
      icon: 'fa-house',
      description: isAdmin.value
        ? 'System overview and management'
        : isProjectManager.value
          ? 'Projects and user management'
          : 'Your research projects',
      variant: 'dashboard'
    },
    'projects': {
      title: 'Projects',
      icon: 'fa-diagram-project',
      description: isAdmin.value
        ? 'Manage and explore all research projects'
        : 'Your research projects',
      variant: 'dashboard'
    },
    'users': {
      title: 'Users',
      icon: 'fa-users',
      description: 'Manage user accounts and permissions',
      variant: 'dashboard'
    },
    'audit-logs': {
      title: 'Audit Logs',
      icon: 'fa-history',
      description: 'Track and review all system changes and activities',
      variant: 'dashboard'
    },
    'project-form': {
      title: 'Project Form',
      icon: 'fa-edit',
      description: 'Create or edit project configurations',
      variant: 'dashboard'
    },
    'docs': {
      title: 'Documentation',
      icon: 'fa-book',
      description: 'Learn how to use Scientry',
      variant: 'dashboard'
    }
  }

  return headerConfig[routeName] || { title: '', description: '', variant: 'dashboard' }
})

// Generate breadcrumbs based on current route
const breadcrumbs = computed(() => {
  const routeName = route.name as string
  const crumbs: Array<{ label: string; to?: any }> = []

  // Only show breadcrumbs if not on home page
  if (routeName === 'home' || routeName === 'projects') {
    return crumbs
  }

  // Always start with Projects
  crumbs.push({ label: 'Projects', to: { name: 'projects' } })

  // Handle project routes
  if (routeName === 'project' || routeName === 'model' || routeName === 'details' || 
      routeName === 'records' || routeName === 'records-edit' || routeName === 'protocols' || 
      routeName === 'images' || routeName === 'link-upload') {
    const projectId = route.params.projectId as string
    // Try to get project name from schema first (loaded when on project page), then from projects list
    const projectName = projectStore.schema?.name || 
                       projectStore.projects.find(p => p.project_id === projectId)?.name || 
                       projectId || 
                       'Project'
    
    crumbs.push({ 
      label: projectName, 
      to: { name: 'project', params: { projectId } } 
    })

    // Handle model routes
    if (routeName === 'model' || routeName === 'details' || routeName === 'records' || 
        routeName === 'records-edit' || routeName === 'protocols' || routeName === 'images' || 
        routeName === 'link-upload') {
      const modelName = route.params.modelName as string
      crumbs.push({ 
        label: modelName || 'Model', 
        to: { name: 'details', params: { projectId, modelName } } 
      })

      // Handle nested routes
      if (routeName === 'records') {
        crumbs.push({ label: 'Records' })
      } else if (routeName === 'records-edit') {
        crumbs.push({ label: 'Records', to: { name: 'records', params: { projectId, modelName } } })
        crumbs.push({ label: 'Edit' })
      } else if (routeName === 'protocols') {
        crumbs.push({ label: 'Protocols' })
      } else if (routeName === 'images') {
        crumbs.push({ label: 'Images' })
      } else if (routeName === 'link-upload') {
        const uploadType = route.params.type as string
        crumbs.push({ label: capitalize(uploadType || 'Upload') })
      }
    }
  } else if (routeName === 'users') {
    crumbs.push({ label: 'Users' })
  } else if (routeName === 'audit-logs') {
    crumbs.push({ label: 'Audit Logs' })
  } else if (routeName === 'project-form') {
    crumbs.push({ label: 'Project Form' })
  } else if (routeName === 'docs') {
    crumbs.push({ label: 'Documentation' })
  }

  return crumbs
})

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

// Provide breadcrumbs to child components
watch(breadcrumbs, () => {
  globalStore.setBreadcrumbs(breadcrumbs.value)
}, { immediate: true })

// Navigation options based on role
const navigationOptions = computed(() => {
  const options = [
    {
      text: 'Projects',
      value: 'projects',
      route: 'projects',
      icon: 'fa-diagram-project',
      description: 'View projects'
    }
  ]

  if (isAdmin.value || isProjectManager.value) {
    options.push({
      text: 'Users',
      value: 'users',
      route: 'users',
      icon: 'fa-users',
      description: 'Manage users'
    })
  }

  if (isAdmin.value) {
    options.push({
      text: 'Audit Logs',
      value: 'audit',
      route: 'audit-logs',
      icon: 'fa-history',
      description: 'View activity'
    })
  }

  return options
})

function isRouteActive(routeName: string): boolean {
  return route.name === routeName
}


onMounted(async () => {
  globalStore.loadThemeLocalStorage()
})

</script>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  background: var(--p-surface-0);
  padding-top: 64px;
  /* Account for fixed navbar */
}

.layout-shell {
  display: flex;
  flex: 1;
  position: relative;
  background: var(--p-surface-50);
  min-height: calc(100vh - 64px);
}

.layout-content {
  flex: 1;
  padding: 2rem;
  min-height: calc(100vh - 64px);
  background: var(--p-surface-0);
  transition: margin 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
}

.layout-content.content-full {
  margin-left: 0;
}

.custom-sidebar {
  width: 280px;
  height: calc(100vh - 64px);
  background: var(--p-surface-0);
  border-right: 1px solid var(--p-border-color);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.1);
  backdrop-filter: blur(10px);
  transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.3s ease;
  position: fixed;
  top: 64px;
  left: 0;
  bottom: 0;
  z-index: 101;
}

.sidebar-overlay {
  transform: translateX(0);
  width: 260px;
}

.sidebar-hidden {
  transform: translateX(-120%);
  box-shadow: none;
}

.sidebar-backdrop {
  position: fixed;
  top: 64px;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.3);
  backdrop-filter: blur(2px);
  z-index: 100;
  transition: background 0.3s ease;
}

/* Sidebar Navigation */
.sidebar-nav {
  padding: 1.5rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  border-radius: 10px;
  text-decoration: none;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  cursor: pointer;
  position: relative;
  overflow: hidden;
  color: var(--p-text-muted-color);
  border: 1px solid transparent;
}

.nav-item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background: var(--p-primary-color);
  transform: scaleY(0);
  transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.nav-item:hover {
  background: var(--p-surface-100);
  border-color: var(--p-border-color);
  transform: translateX(4px);
  color: var(--p-text-color);
}

.nav-item:hover::before {
  transform: scaleY(1);
}

.nav-item.active {
  background: var(--p-surface-100);
  border-color: var(--p-border-color);
  color: var(--p-text-color);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.1);
}

.nav-item.active::before {
  transform: scaleY(1);
}

.nav-icon {
  color: var(--p-text-muted-color);
  transition: all 0.3s ease;
  flex-shrink: 0;
  font-size: 1.25rem;
}

.nav-item:hover .nav-icon,
.nav-item.active .nav-icon {
  color: var(--p-primary-color);
  transform: scale(1.1);
}

.nav-content {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
  min-width: 0;
}

.nav-title {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--p-text-color);
  transition: color 0.3s ease;
}

.nav-item.active .nav-title {
  color: var(--p-primary-color);
}

.nav-description {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
  line-height: 1.3;
}


/* Page Transitions */
.page-fade-enter-active,
.page-fade-leave-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.page-fade-enter-from {
  opacity: 0;
  transform: translateY(10px);
}

.page-fade-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}


/* Responsive */
@media (max-width: 1024px) {
  .layout-content {
    padding: 1.5rem;
  }
}

@media (max-width: 768px) {
  .layout-shell {
    flex-direction: column;
  }

  .custom-sidebar {
    width: 240px;
    height: calc(100vh - 64px);
  }

  .layout-content {
    padding: 1.25rem;
    margin-left: 0;
  }
}

@media (max-width: 480px) {
  .layout-content {
    padding: 1rem;
  }
}

/* Dark mode adjustments */
:deep(.dark-mode) .layout-shell {
  background: var(--p-surface-50);
}

:deep(.dark-mode) .custom-sidebar {
  background: var(--p-surface-0);
  border-color: var(--p-border-color);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3), 0 1px 2px rgba(0, 0, 0, 0.2);
}

:deep(.dark-mode) .sidebar-backdrop {
  background: rgba(0, 0, 0, 0.5);
}
</style>
