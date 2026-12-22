import { defineStore } from 'pinia'
import { useToast } from '../services/primevue/toast'
import { useColors } from '../services/primevue/colors'
import { ModelKeys, Theme } from '../data/types';
import AuthService from '../services/clients/AuthService';
import { catchError } from '../composables/toastMessages';
import StatsService from '../services/clients/StatsService';

const STORAGE_KEY = 'theme';
const savedTheme = localStorage.getItem(STORAGE_KEY) || 'light'

// Lazy toast initialization - only call useToast when needed
function getToast() {
    return useToast()
}

const AUTH_KEY = 'auth'
const isAuth = localStorage.getItem(AUTH_KEY) === 'true'
const initUser = {
  name: '',
  role: '',
  projects: [] as string[]
}

const initCounts: Record<ModelKeys, number> = {
  models: 0,
  records: 0,
  projects: 0,
  protocols: 0,
  images: 0
}

export const useGlobalStore = defineStore('global', {
  state: () => {
    return {
      user: { ...initUser },
      loading: false,
      counts: { ...initCounts } as Record<ModelKeys, number>,
      isAuthenticated: isAuth,
      recordStats: [] as [string, number][],
      showLoginModal: false,
      isSidebarVisible: true,
      showDeleteConfirmation: false,
      theme: savedTheme,
      toast: (options: any) => getToast().init(options),
      breadcrumbs: [] as Array<{ label: string; to?: any }>
    }
  },

  actions: {
    toggleSidebar() {
      this.isSidebarVisible = !this.isSidebarVisible
    },
    toggleLoginModal() {
      this.showLoginModal = !this.showLoginModal
    },
    setBreadcrumbs(breadcrumbs: Array<{ label: string; to?: any }>) {
      this.breadcrumbs = breadcrumbs
    },

    setTheme(value: Theme) {
      this.theme = value;
      const { applyPreset } = useColors()
      applyPreset(this.theme)
      localStorage.setItem(STORAGE_KEY, this.theme);
    },

    loadThemeLocalStorage() {
      const savedState = localStorage.getItem(STORAGE_KEY);
      if (savedState) {
        this.theme = savedState
        const { applyPreset } = useColors()
        applyPreset(this.theme)
      }
    },

    setUser(data: Record<string, any>) {
      this.user.name = data.name
      this.user.role = data.role
      this.user.projects = data.projects
      localStorage.setItem(AUTH_KEY, 'true');
      this.isAuthenticated = true
    },

    async login(name: string, password: string) {
      try {
        const { data } = await AuthService.login({ name, password })
        this.setUser(data)
        // Toast will be shown from the Login component after navigation
      } catch (error) {
        console.error(error)
        this.toast({ message: 'Bad user or password', color: 'danger' })
        this.isAuthenticated = false
        localStorage.setItem(AUTH_KEY, 'false');
      }
    },
    async logout() {
      await AuthService.logout()
      this.user = { ...initUser }
      localStorage.setItem(AUTH_KEY, 'false');
      this.isAuthenticated = false
    },
    async checkUserIsLoggedIn() {
      if (!this.isAuthenticated) return
      try {
        const { data } = await AuthService.check()
        this.setUser(data)
      } catch (error) {
        console.error(error)
        localStorage.setItem(AUTH_KEY, 'false');
        this.isAuthenticated = false
      }
    },
    async lookupData() {
      try {
        this.loading = true
        const { data } = await StatsService.lookupData()
        this.counts = { ...data }
      } catch (error) {
        catchError(error)
      } finally {
        this.loading = false
      }
    },
    async getRecordStats(field: string, query: Record<string, any>) {
      try {
        this.loading = true
        const { data } = await StatsService.getRecordStats(field, query)
        this.recordStats = Object.entries(data)
      } catch (error) {
        catchError(error)
      } finally {
        this.loading = false
      }
    },
  },
})
