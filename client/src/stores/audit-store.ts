import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { AuditLog } from '../data/types'
import AuditService from '../services/clients/AuditService'

export const useAuditStore = defineStore('audit', () => {
  const auditLogs = ref<AuditLog[]>([])
  const totalLogs = ref(0)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const recentProjectsActivities = ref<AuditLog[]>([])

  async function fetchAuditLogs(params: {
    projectId?: string
    documentType?: string
    documentId?: string
    limit?: number
    offset?: number
    sortOrder?: string
  }) {
    loading.value = true
    error.value = null
    try {
      const { data } = await AuditService.getAuditLogs(params)
      auditLogs.value = data.data
      totalLogs.value = data.total
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to fetch audit logs'
    } finally {
      loading.value = false
    }
  }

  async function fetchProjectsRecentActivity(projectIds: string[]) {
    loading.value = true
    error.value = null
    try {
      const results = await Promise.all(projectIds.map(projectId => AuditService.getProjectAuditLogs(projectId, {limit: 5, offset: 0, sort_order: 'desc', sort_column: 'timestamp'})))
      recentProjectsActivities.value = results.flatMap(({data}) => data.data).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to fetch recent activity'
    } finally {
      loading.value = false
    }
  }

  return {
    auditLogs,
    totalLogs,
    loading,
    error,
    fetchAuditLogs,
    fetchProjectsRecentActivity,
    recentProjectsActivities
  }
}) 