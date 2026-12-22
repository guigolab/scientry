<template>
  <div class="min-h-[calc(100vh-64px)] w-full">
    <!-- Loading State -->
    <div v-if="isLoading" class="flex min-h-[60vh] items-center justify-center">
      <ProgressSpinner />
    </div>

    <!-- Dashboard Content -->
    <div v-else class="space-y-6">
      <!-- Welcome Section -->
      <div class="rounded-2xl border border-slate-200 bg-white p-12 shadow-sm">
        <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 class="text-3xl font-bold text-slate-900">
              Welcome back, {{ userName }}! 👋
            </h1>
            <p class="text-slate-600">
              {{ getWelcomeMessage() }}
            </p>
          </div>
          <div class="flex items-center gap-3">
            <Chip :label="formatRole(userRole)" :severity="getRoleSeverity(userRole)" />
            <Button
              v-if="canCreateProject"
              @click="handleCreateProject"
              icon="pi pi-plus"
              severity="success"
              label="New Project"
              class="shadow-sm"
            />
          </div>
        </div>
      </div>

      <!-- Quick Stats -->
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon="fa-diagram-project"
          :value="totalProjects"
          label="Projects"
          color="primary"
        />
        <StatCard
          icon="fa-cube"
          :value="totalModels"
          label="Models"
          color="info"
        />
        <StatCard
          icon="fa-database"
          :value="totalRecords"
          label="Records"
          color="success"
        />
        <StatCard
          v-if="isAdmin"
          icon="fa-users"
          :value="totalUsers"
          label="Users"
          color="warning"
        />
      </div>

      <!-- Main Content Grid -->
      <div class="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <!-- Projects Section - Takes 2 columns on large screens -->
        <div class="min-w-0">
          <div class="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div class="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div class="flex items-center gap-3">
                <i class="pi pi-folder text-2xl text-primary-500"></i>
                <h2 class="text-xl font-semibold text-slate-900">My Projects</h2>
              </div>
              <Button
                v-if="canCreateProject"
                @click="handleCreateProject"
                icon="pi pi-plus"
                text
                size="small"
                label="Create"
              />
            </div>
            <div class="space-y-6 px-6 py-6">
              <!-- Projects Grid -->
              <div v-if="projects.length > 0" class="grid gap-4 md:grid-cols-2">
                <div
                  v-for="project in projects"
                  :key="project.project_id"
                  @click="goToProject(project)"
                  class="group cursor-pointer rounded-xl border border-slate-200 bg-slate-50/80 p-5 transition-all hover:-translate-y-1 hover:border-primary-400 hover:shadow-lg"
                >
                  <div class="flex items-start justify-between">
                    <div class="flex items-center gap-3">
                      <div class="flex h-12 w-12 items-center justify-center rounded-lg bg-primary-100">
                        <i class="pi pi-folder text-primary-600 dark:text-primary-400"></i>
                      </div>
    <div>
                        <h3 class="font-semibold text-slate-900 transition-colors group-hover:text-primary-600">
                          {{ project.name }}
                        </h3>
                        <p class="text-sm text-slate-500">v{{ project.version }}</p>
                      </div>
                    </div>
                    <Chip
                      :label="project.archived ? 'Archived' : 'Active'"
                      :severity="project.archived ? 'warning' : 'success'"
                      size="small"
                    />
                  </div>
                  <p v-if="project.description" class="mb-4 min-h-[3.25rem] text-sm text-slate-600">
                    {{ project.description }}
                  </p>
                  <div class="flex items-center gap-4 text-xs text-slate-500">
                    <div class="flex items-center gap-1">
                      <i class="pi pi-cube"></i>
                      <span>{{ project.models?.length || 0 }} models</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Empty State -->
              <div v-else class="flex flex-col items-center justify-center gap-4 py-12 text-center">
                <div class="flex h-20 w-20 items-center justify-center rounded-full bg-slate-100">
                  <i class="pi pi-folder text-3xl text-slate-400"></i>
                </div>
                <h3 class="text-lg font-semibold text-slate-900">No projects yet</h3>
                <p class="text-slate-600">
                  {{ canCreateProject ? 'Get started by creating your first project' : 'Contact an administrator to get access to projects' }}
                </p>
                <Button
                  v-if="canCreateProject"
                  @click="handleCreateProject"
                  icon="pi pi-plus"
                  severity="success"
                  label="Create Project"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- Sidebar Widgets -->
        <div class="flex flex-col gap-6">
          <!-- Recent Activity Widget (for Researchers) -->
          <div
            v-if="isResearcher"
            class="rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div class="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
              <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-100">
                <i class="pi pi-clock text-sky-600"></i>
              </div>
              <h3 class="text-base font-semibold text-slate-900">Recent Activity</h3>
            </div>
            <div class="px-5 py-4">
              <div v-if="recentActivity.length > 0" class="space-y-3">
                <div
                  v-for="(activity, index) in recentActivity"
                  :key="index"
                  class="flex items-start gap-3 rounded-lg bg-slate-50 p-3 transition hover:bg-slate-100"
                >
                  <div class="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200">
                    <i :class="getActivityIcon(activity.document_type)" class="text-sm text-primary-600"></i>
                  </div>
                  <div class="flex-1">
                    <p class="text-sm font-medium text-slate-900">
                      {{ activity.action }}
                    </p>
                    <p class="text-xs text-slate-500">
                      {{ formatTimeAgo(activity.timestamp.$date) }}
                    </p>
                  </div>
                </div>
              </div>
              <div v-else class="flex flex-col items-center gap-2 py-8 text-center text-slate-500">
                <i class="pi pi-inbox text-3xl"></i>
                <p class="text-sm">No recent activity</p>
              </div>
            </div>
          </div>

          <!-- Audit Logs Widget (for Admin) -->
          <div
            v-if="isAdmin"
            class="rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div class="flex items-center gap-3">
                <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100">
                  <i class="pi pi-history text-amber-600"></i>
                </div>
                <h3 class="text-base font-semibold text-slate-900">Recent Audit Logs</h3>
              </div>
              <Button
                @click="goToAuditLogs"
                icon="pi pi-arrow-right"
                text
                size="small"
                v-tooltip="'View all logs'"
              />
            </div>
            <div class="px-5 py-4">
              <div v-if="auditLogs.length > 0" class="space-y-3">
                <div
                  v-for="log in auditLogs"
                  :key="log.id"
                  class="flex items-start gap-3 rounded-lg bg-slate-50 p-3 transition hover:bg-slate-100"
                >
                  <Chip
                    :label="log.action"
                    :severity="getActionColor(log.action)"
                    size="small"
                  />
                  <div class="flex-1 min-w-0">
                    <p class="text-sm font-medium text-slate-900">
                      {{ log.user }}
                    </p>
                    <p class="text-xs text-slate-500">
                      {{ formatTimeAgo(log.timestamp.$date) }}
                    </p>
                  </div>
                </div>
              </div>
              <div class="flex flex-col items-center gap-2 py-8 text-center text-slate-500" v-else>
                <i class="pi pi-inbox text-3xl"></i>
                <p class="text-sm">No audit logs</p>
              </div>
            </div>
          </div>

          <!-- Users Widget (for Admin/PM) -->
          <div
            v-if="isAdmin || isProjectManager"
            class="rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div class="flex items-center gap-3">
                <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100">
                  <i class="pi pi-users text-emerald-600"></i>
                </div>
                <h3 class="text-base font-semibold text-slate-900">Users</h3>
              </div>
              <Button
                @click="goToUsers"
                icon="pi pi-arrow-right"
                text
                size="small"
                v-tooltip="'View all users'"
              />
            </div>
            <div class="px-5 py-4">
              <div v-if="users.length > 0" class="space-y-3">
                <div
                  v-for="user in users.slice(0, 5)"
                  :key="user.name"
                  class="flex items-center gap-3 rounded-lg bg-slate-50 p-3 transition hover:bg-slate-100"
                >
                  <div class="flex h-10 w-10 items-center justify-center rounded-full bg-primary-100">
                    <i class="pi pi-user text-primary-600"></i>
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-medium text-slate-900">
                      {{ user.name }}
                    </p>
                    <Chip
                      :label="formatRole(user.role)"
                      :severity="getRoleSeverity(user.role)"
                      size="small"
                      class="mt-1"
                    />
                  </div>
                </div>
                <div v-if="users.length > 5" class="pt-2 text-center">
                  <Button
                    @click="goToUsers"
                    label="View all users"
                    text
                    size="small"
                    class="text-primary-600"
                  />
                </div>
              </div>
              <div class="flex flex-col items-center gap-2 py-8 text-center text-slate-500" v-else>
                <i class="pi pi-inbox text-3xl"></i>
                <p class="text-sm">No users found</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useGlobalStore } from '../stores/global-store'
import { useProjectStore } from '../stores/project-store'
import { useUserStore } from '../stores/user-store'
import { useAuditStore } from '../stores/audit-store'
import StatCard from '../components/layout/StatCard.vue'
import Button from 'primevue/button'
import Chip from 'primevue/chip'
import ProgressSpinner from 'primevue/progressspinner'
import ProjectService from '../services/clients/ProjectService'
import { ModelKeys } from '../data/types'

const router = useRouter()
const globalStore = useGlobalStore()
const projectStore = useProjectStore()
const userStore = useUserStore()
const auditStore = useAuditStore()

// User info
const userName = computed(() => globalStore.user.name)
const userRole = computed(() => globalStore.user.role)
const isAdmin = computed(() => userRole.value === 'admin')
const isProjectManager = computed(() => userRole.value === 'project_manager')
const isDataManager = computed(() => userRole.value === 'data_manager')
const isResearcher = computed(() => userRole.value === 'researcher')
const canCreateProject = computed(() => isAdmin.value || isProjectManager.value)

// Loading state
const isLoading = ref(true)

// Projects
const projects = computed(() => projectStore.projects)
const totalProjects = computed(() => projectStore.total || projects.value.length)
// Stats
const totalModels = computed(() =>globalStore.counts.models || 0)
const totalRecords = computed(() => globalStore.counts.records || 0)
const totalUsers = ref(0)

// Widget data
const auditLogs = computed(() => auditStore.auditLogs.slice(0, 5))
const users = computed(() => userStore.users)

// Recent activity for researchers
const recentActivity = computed(() => auditStore.recentProjectsActivities)

// Fetch data on mount
onMounted(async () => {
  try {
    isLoading.value = true
    
    // Fetch projects
    await projectStore.getProjects(
      { offset: 0, limit: 10, archived: false },
      userRole.value,
      userName.value
    )
    if (!isAdmin.value) {
        const results = await Promise.all(projects.value.map(project => ProjectService.lookupProject(project.project_id)))
        //get lookup from project lookup
        //count models and records 
        //merge results into a single object
        const mergedResults = results.reduce((acc, curr) => {
            Object.entries(curr.data).forEach(([key, value]) => {
                acc[key as keyof typeof acc] = (acc[key as keyof typeof acc] || 0) + (value as number)
            })
            return acc
        }, {} as Record<string, number>) as Record<string, number>
        globalStore.counts.models = Object.keys(mergedResults).length
        globalStore.counts.records = Object.values(mergedResults).reduce((acc, curr) => acc + (curr as number), 0)
    }else{
        await globalStore.lookupData()
    }

    // Fetch audit logs (admin only)
    if (isAdmin.value) {
      await auditStore.fetchAuditLogs({ limit: 5, offset: 0 })
    }

    // Fetch users (admin/pm only)
    if (isAdmin.value || isProjectManager.value) {
      await userStore.fetchUsers({ limit: 10, offset: 0 })
      totalUsers.value = userStore.total
    }

    // Generate recent activity for researchers
    if (isResearcher.value) {
        await auditStore.fetchProjectsRecentActivity(projects.value.map(project => project.project_id))
    }
  } catch (error) {
    console.error('Error loading dashboard:', error)
  } finally {
    isLoading.value = false
  }
})

// Helper functions
function getWelcomeMessage(): string {
  if (isAdmin.value) {
    return 'System overview and management dashboard'
  } else if (isProjectManager.value) {
    return 'Manage your projects and team members'
  } else if (isDataManager.value) {
    return 'Manage data for your assigned projects'
  } else {
    return 'Explore your assigned research projects'
  }
}

async function getProjectRecentActivity(projectId: string) {
  await auditStore.fetchProjectsRecentActivity([projectId])
}

function formatRole(role: string): string {
  const roleMap: Record<string, string> = {
    admin: 'Administrator',
    project_manager: 'Project Manager',
    data_manager: 'Data Manager',
    researcher: 'Researcher'
  }
  return roleMap[role] || role
}

function getRoleSeverity(role: string): string {
  const severityMap: Record<string, string> = {
    admin: 'danger',
    project_manager: 'warning',
    data_manager: 'info',
    researcher: 'success'
  }
  return severityMap[role] || 'primary'
}

function getActionColor(action: string): string {
  const colors: Record<string, string> = {
    create: 'success',
    update: 'warning',
    delete: 'danger',
    archive: 'info',
    unarchive: 'info'
  }
  return colors[action] || 'primary'
}

function formatTimeAgo(date: string): string {
  if (!date) return 'N/A'
  const now = new Date()
  const then = new Date(date)
  const diffInSeconds = Math.floor((now.getTime() - then.getTime()) / 1000)
  
  if (diffInSeconds < 60) return 'Just now'
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`
  return `${Math.floor(diffInSeconds / 86400)}d ago`
}

function getActivityIcon(type: string): string {
  const iconMap: Record<string, string> = {
    record: 'pi pi-database',
    model: 'pi pi-cube',
    project: 'pi pi-folder',
    protocol: 'pi pi-file',
    image: 'pi pi-image'
  }
  return iconMap[type] || 'pi pi-info-circle'
}

// Navigation functions
function goToProject(project: any) {
  router.push({ name: 'project', params: { projectId: project.project_id } })
}

function goToAuditLogs() {
  router.push({ name: 'audit-logs' })
}

function goToUsers() {
  router.push({ name: 'users' })
}

function handleCreateProject() {
  router.push({ name: 'project-form' })
}
</script>

<style scoped>
/* Dashboard Page */
.dashboard-page {
  min-height: calc(100vh - 64px);
  background: var(--p-surface-0);
  width: 100%;
}

/* Loading State */
.loading-container {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
}

/* Dashboard Content */
.dashboard-content {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* Welcome Card */
.welcome-card {
  background: var(--p-surface-0);
  border-radius: 1rem;
  padding: 1.5rem;
  border: 1px solid var(--p-border-color);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.1);
}

.welcome-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1rem;
}

.welcome-title {
  font-size: 1.875rem;
  font-weight: 700;
  color: var(--p-text-color);
  margin-bottom: 0.5rem;
}

.welcome-description {
  color: var(--p-text-muted-color);
  font-size: 0.9375rem;
}

.welcome-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.create-btn {
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

/* Stats Grid */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
}

/* Main Grid */
.main-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
}

@media (min-width: 1024px) {
  .main-grid {
    grid-template-columns: 2fr 1fr;
  }
}

/* Projects Section */
.projects-section {
  min-width: 0;
}

/* Content Card */
.content-card {
  background: var(--p-surface-0);
  border-radius: 1rem;
  border: 1px solid var(--p-border-color);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  transition: box-shadow 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.content-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.card-header {
  padding: 1.5rem;
  border-bottom: 1px solid var(--p-border-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.card-header-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.card-icon {
  font-size: 1.5rem;
  color: var(--p-primary-color);
}

.card-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--p-text-color);
}

.card-content {
  padding: 1.5rem;
}

/* Projects Grid */
.projects-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1rem;
}

/* Project Card */
.project-card {
  cursor: pointer;
  background: var(--p-surface-50);
  border-radius: 0.75rem;
  padding: 1.25rem;
  border: 1px solid var(--p-border-color);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.project-card:hover {
  background: var(--p-surface-100);
  border-color: var(--p-primary-color);
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.project-card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}

.project-card-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
}

.project-icon-wrapper {
  width: 3rem;
  height: 3rem;
  border-radius: 0.5rem;
  background: var(--p-surface-100);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.project-icon {
  font-size: 1.25rem;
  color: var(--p-primary-color);
}

.project-name {
  font-weight: 600;
  color: var(--p-text-color);
  transition: color 0.3s ease;
  margin-bottom: 0.25rem;
}

.project-card:hover .project-name {
  color: var(--p-primary-color);
}

.project-version {
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.project-description {
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
  margin-bottom: 1rem;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.project-meta {
  display: flex;
  align-items: center;
  gap: 1rem;
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}

.project-meta-item {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

/* Empty State */
.empty-state {
  text-align: center;
  padding: 3rem 1rem;
}

.empty-icon-wrapper {
  width: 5rem;
  height: 5rem;
  margin: 0 auto 1rem;
  border-radius: 50%;
  background: var(--p-surface-100);
  display: flex;
  align-items: center;
  justify-content: center;
}

.empty-icon {
  font-size: 2rem;
  color: var(--p-text-muted-color);
}

.empty-title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--p-text-color);
  margin-bottom: 0.5rem;
}

.empty-description {
  color: var(--p-text-muted-color);
  margin-bottom: 1rem;
}

/* Widgets Section */
.widgets-section {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* Widget Card */
.widget-card {
  background: var(--p-surface-0);
  border-radius: 1rem;
  border: 1px solid var(--p-border-color);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  transition: box-shadow 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.widget-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.widget-header {
  padding: 1.25rem;
  border-bottom: 1px solid var(--p-border-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.widget-header-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.widget-icon {
  font-size: 1.25rem;
}

.widget-icon-info {
  color: var(--p-info-color);
}

.widget-icon-warning {
  color: var(--p-warning-color);
}

.widget-icon-success {
  color: var(--p-success-color);
}

.widget-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--p-text-color);
}

.widget-content {
  padding: 1.25rem;
}

/* Widget List */
.widget-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.widget-item {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.75rem;
  border-radius: 0.5rem;
  background: var(--p-surface-100);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.widget-item:hover {
  background: var(--p-surface-200);
}

.widget-item-icon {
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  background: var(--p-surface-200);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.widget-item-icon-inner {
  font-size: 0.875rem;
  color: var(--p-primary-color);
}

.widget-item-content {
  flex: 1;
  min-width: 0;
}

.widget-item-title {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--p-text-color);
  margin-bottom: 0.25rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.widget-item-subtitle {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}

.widget-chip {
  margin-top: 0.25rem;
}

.widget-more {
  text-align: center;
  padding-top: 0.5rem;
}

.widget-more-btn {
  color: var(--p-primary-color);
}

/* Widget Empty */
.widget-empty {
  text-align: center;
  padding: 2rem 1rem;
}

.widget-empty-icon {
  font-size: 2rem;
  color: var(--p-text-muted-color);
  margin-bottom: 0.5rem;
}

.widget-empty-text {
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

/* Responsive */
@media (max-width: 1024px) {
  .main-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {

  .welcome-header {
    flex-direction: column;
    align-items: flex-start;
  }

  .projects-grid {
    grid-template-columns: 1fr;
  }

  .card-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }
}

@media (max-width: 480px) {
  .dashboard-content {
    gap: 1rem;
  }

  .welcome-card {
    padding: 1rem;
  }

  .card-content {
    padding: 1rem;
  }

  .widget-content {
    padding: 1rem;
  }
}

/* Dark mode adjustments */
:deep(.dark-mode) .dashboard-page {
  background: var(--p-surface-50);
}

:deep(.dark-mode) .project-card {
  background: var(--p-surface-100);
}

:deep(.dark-mode) .project-card:hover {
  background: var(--p-surface-200);
}

:deep(.dark-mode) .widget-item {
  background: var(--p-surface-100);
}

:deep(.dark-mode) .widget-item:hover {
  background: var(--p-surface-200);
}
</style>
