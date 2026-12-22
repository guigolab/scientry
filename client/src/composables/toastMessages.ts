import { AxiosError } from 'axios'
import { useToast } from '../services/primevue/toast'
import { ErrorResponseData } from '../data/types'

// Lazy initialization - only call useToast when the function is invoked
// This ensures ToastService is available
function getToast() {
    return useToast()
}

export function catchError(error: any) {
    const { init } = getToast()
    const axiosError = error as AxiosError<ErrorResponseData>
    let message
    if (axiosError.response && axiosError.response.status === 401) {
        init({ message: 'Your session has expired. Please login again.', color: 'danger', duration: 3000, closeable:true })
        return //let the interceptor handle it
    }
    if (axiosError.response && axiosError.response.data && axiosError.response.data.message) {
        message = axiosError.response.data.message

    } else {
        message = axiosError.message
    }
    init({ message: message, color: 'danger', duration: 3000, closeable:true })
}

function showToastMessage(message: string, color: 'success' | 'info' | 'warning' | 'danger', duration = 3000) {
    const { init } = getToast()
    init({
        message,
        duration,
        color,
        closeable: true,
    })
}

export function showSuccess(message: string, duration = 3000) {
    showToastMessage(message, 'success', duration)
}

export function showInfo(message: string, duration = 3000) {
    showToastMessage(message, 'info', duration)
}

export function showWarning(message: string, duration = 3000) {
    showToastMessage(message, 'warning', duration)
}

export function showError(message: string, duration = 3000) {
    showToastMessage(message, 'danger', duration)
}

// Backwards compatibility for existing imports
export function success(message: string, duration = 3000) {
    showSuccess(message, duration)
}