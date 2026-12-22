import axios from 'axios'
import { useGlobalStore } from './stores/global-store'
import router from './router'

// In dev mode, use relative path to leverage Vite proxy
// In production, use VITE_API_PATH or construct from BASE_URL
const baseURL = import.meta.env.DEV 
  ? '/api' 
  : (import.meta.env.VITE_API_PATH 
    ? import.meta.env.VITE_API_PATH 
    : (import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL + 'api' : import.meta.env.BASE_URL + '/api'))


const base = axios.create({
  baseURL: baseURL,
  timeout: 60000,
  withCredentials: true, // Send cookies with requests
  headers: {
    'Content-type': 'application/json',
  },
})

const yaml = axios.create({
  baseURL: baseURL,
  withCredentials: true, // Send cookies with requests
  headers: {
    'Content-type': 'application/x-yaml',
  }
})
const submitInstance = axios.create({
  baseURL: baseURL,
  timeout: 60000, // Default timeout for regular requests
  withCredentials: true, // Send cookies with requests
  headers: {
    'Content-type': 'application/json',
  },
})

// Separate instance for file uploads with extended timeout
const uploadInstance = axios.create({
  baseURL: baseURL,
  timeout: 3600000, // 1 hour timeout for large file uploads
  withCredentials: true,
})

// Add interceptors to uploadInstance for CSRF tokens
uploadInstance.interceptors.request.use(
  (config) => {
      config.headers = {
          'X-CSRF-TOKEN': getCookie('csrf_access_token'),
      }
      config.xsrfCookieName = 'csrf_access_token'
      config.xsrfHeaderName = 'X-CSRF-TOKEN'
      // Don't set Content-Type for FormData - let browser set it with boundary
      if (!(config.data instanceof FormData)) {
        config.headers['Content-Type'] = 'application/json'
      }
      return config
  },
  (error) => {
      return Promise.reject(error)
  },
)

uploadInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const gStore = useGlobalStore()
      gStore.isAuthenticated = false
      router.push('/login')
    }
    return Promise.reject(error)
  }
)

function getCookie(name) {
  const value = `; ${document.cookie}`
  const parts = value.split(`; ${name}=`)
  if (parts.length === 2) return parts.pop().split(';').shift()
}

submitInstance.interceptors.request.use(
  (config) => {
      config.headers = {
          'X-CSRF-TOKEN': getCookie('csrf_access_token'),
          'Content-Type': 'application/json',
      }
      config.xsrfCookieName = 'csrf_access_token'
      config.xsrfHeaderName = 'X-CSRF-TOKEN'
      return config
  },
  (error) => {
      return Promise.reject(error)
  },
)

submitInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const gStore = useGlobalStore()
      gStore.isAuthenticated = false
      router.push('/login')
    }
    return Promise.reject(error)
  }
)

const download = axios.create({
  baseURL: baseURL,
  withCredentials: true, // Send cookies with requests
  responseType: 'blob'
})

export default {
  submission: submitInstance,
  base: base,
  yaml: yaml,
  download: download,
  upload: uploadInstance
}
