import { useToast as usePrimeToast } from 'primevue/usetoast'
import { getCurrentInstance } from 'vue'

type ToastColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'danger'

interface ToastOptions {
  message: string
  color?: ToastColor | string
  duration?: number
  closeable?: boolean
  title?: string
}

const severityMap: Record<string, 'success' | 'info' | 'warn' | 'error'> = {
  primary: 'info',
  secondary: 'info',
  success: 'success',
  info: 'info',
  warning: 'warn',
  danger: 'error',
}

// Store a reference to the toast instance
let cachedToastInstance: ReturnType<typeof usePrimeToast> | null = null

function getToastInstance() {
  // Try to get from current component context first
  const instance = getCurrentInstance()
  
  if (instance) {
    try {
      // Try to use the composable - this works if called from component context
      const toast = usePrimeToast()
      if (!cachedToastInstance) {
        cachedToastInstance = toast
      }
      return toast
    } catch (e) {
      // If composable fails, try to get from app context
      const app = instance.appContext.app
      if (app) {
        // Access toast service from app's provide/inject
        const toastService = (app.config.globalProperties as any).$toast
        if (toastService) {
          return toastService
        }
      }
    }
  }

  // If we have a cached instance, use it (for stores)
  if (cachedToastInstance) {
    return cachedToastInstance
  }

  // Last resort: try to use the composable directly
  // This will fail if called outside component context
  try {
    cachedToastInstance = usePrimeToast()
    return cachedToastInstance
  } catch (e) {
    // Return a no-op implementation to prevent crashes
    // The toast will be initialized on next component access
    return {
      add: () => {
        // Silently fail - toast will work once a component calls useToast
      },
      remove: () => {},
      removeAllGroups: () => {},
    }
  }
}

export function useToast() {
  const toast = getToastInstance()

  const init = (options: ToastOptions) => {
    if (!options?.message) {
      return
    }

    const severity = severityMap[options.color ?? 'info'] ?? 'info'

    toast.add({
      severity,
      summary: options.title ?? options.message,
      detail: options.title ? options.message : undefined,
      life: options.duration ?? 3000,
      closable: options.closeable ?? true,
    })
  }

  const clear = () => toast.removeAllGroups()

  return { init, clear, toast }
}

export default useToast

