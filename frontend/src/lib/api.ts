import axios, {
  AxiosInstance,
  AxiosError,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios'
import { ApiError, ApiResponse, AuthResponse, RefreshAuthResponse } from '@/types'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

/**
 * Create and configure axios instance
 */
const createApiClient = (): AxiosInstance => {
  const instance = axios.create({
    baseURL: API_BASE_URL,
    timeout: 30000,
    headers: {
      'Content-Type': 'application/json',
    },
  })

  // Request interceptor - add auth token
  instance.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
      const token = localStorage.getItem('authToken')
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
      }
      return config
    },
    (error: AxiosError) => {
      return Promise.reject(error)
    }
  )

  // Response interceptor - handle auth refresh
  instance.interceptors.response.use(
    (response: AxiosResponse) => response,
    async (error: AxiosError) => {
      const originalRequest = error.config as InternalAxiosRequestConfig & {
        _retry?: boolean
      }

      // Handle 401 - try to refresh token
      if (error.response?.status === 401 && !originalRequest._retry) {
        originalRequest._retry = true

        try {
          const refreshToken = localStorage.getItem('refreshToken')
          if (refreshToken) {
            const response = await axios.post<ApiResponse<RefreshAuthResponse>>(
              `${API_BASE_URL.replace(/\/$/, '')}/auth/refresh`,
              { refreshToken }
            )

            const accessToken = response.data?.data?.accessToken
            if (!accessToken) {
              throw new Error('Refresh token response did not include a new access token')
            }
            localStorage.setItem('authToken', accessToken)
            originalRequest.headers.Authorization = `Bearer ${accessToken}`
            return instance(originalRequest)
          }
        } catch (refreshError) {
          localStorage.removeItem('authToken')
          localStorage.removeItem('refreshToken')
          window.location.href = '/login'
          return Promise.reject(refreshError)
        }
      }

      // Normalize error response
      return Promise.reject(normalizeError(error))
    }
  )

  return instance
}

/**
 * Normalize error responses
 */
function normalizeError(error: AxiosError): ApiError {
  if (error.response?.data) {
    const data = error.response.data as Record<string, unknown>
    const nestedError = data.error as Record<string, unknown> | undefined
    return {
      code: (nestedError?.code as string) || (data.code as string) || 'UNKNOWN_ERROR',
      message:
        (nestedError?.message as string) ||
        (data.message as string) ||
        'An unexpected error occurred',
      statusCode: error.response.status,
      errors:
        (nestedError?.details as Record<string, string[]>) ||
        (data.errors as Record<string, string[]>) ||
        undefined,
      timestamp: new Date().toISOString(),
    }
  }

  return {
    code: error.code || 'NETWORK_ERROR',
    message: error.message || 'Network request failed',
    statusCode: error.response?.status || 0,
    timestamp: new Date().toISOString(),
  }
}

/**
 * API client instance
 */
export const apiClient: AxiosInstance = createApiClient()

/**
 * Auth API endpoints
 */
export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post<ApiResponse<AuthResponse>>('/auth/login', {
      email,
      password,
    }),
  logout: () => apiClient.post('/auth/logout'),
  refresh: (refreshToken: string) =>
    apiClient.post<ApiResponse<RefreshAuthResponse>>('/auth/refresh', { refreshToken }),
  me: () => apiClient.get('/auth/me'),
}

/**
 * Students API endpoints
 */
export const studentsApi = {
  list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
    apiClient.get('/students', { params: { page, limit, ...filters } }),
  get: (id: string) => apiClient.get(`/students/${id}`),
  create: (data: Record<string, unknown>) => apiClient.post('/students', data),
  update: (id: string, data: Record<string, unknown>) => apiClient.put(`/students/${id}`, data),
  delete: (id: string) => apiClient.delete(`/students/${id}`),
}

/**
 * Teachers API endpoints
 */
export const teachersApi = {
  list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
    apiClient.get('/teachers', { params: { page, limit, ...filters } }),
  get: (id: string) => apiClient.get(`/teachers/${id}`),
  create: (data: Record<string, unknown>) => apiClient.post('/teachers', data),
  update: (id: string, data: Record<string, unknown>) => apiClient.put(`/teachers/${id}`, data),
  delete: (id: string) => apiClient.delete(`/teachers/${id}`),
}

/**
 * Classes API endpoints
 */
export const classesApi = {
  list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
    apiClient.get('/classes', { params: { page, limit, ...filters } }),
  get: (id: string) => apiClient.get(`/classes/${id}`),
  create: (data: Record<string, unknown>) => apiClient.post('/classes', data),
  update: (id: string, data: Record<string, unknown>) => apiClient.put(`/classes/${id}`, data),
  delete: (id: string) => apiClient.delete(`/classes/${id}`),
}

/**
 * Attendance API endpoints
 */
export const attendanceApi = {
  list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
    apiClient.get('/attendance', { params: { page, limit, ...filters } }),
  get: (id: string) => apiClient.get(`/attendance/${id}`),
  create: (data: Record<string, unknown>) => apiClient.post('/attendance', data),
  update: (id: string, data: Record<string, unknown>) =>
    apiClient.put(`/attendance/${id}`, data),
}

/**
 * Grades API endpoints
 */
export const gradesApi = {
  list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
    apiClient.get('/grades', { params: { page, limit, ...filters } }),
  get: (id: string) => apiClient.get(`/grades/${id}`),
  create: (data: Record<string, unknown>) => apiClient.post('/grades', data),
  update: (id: string, data: Record<string, unknown>) => apiClient.put(`/grades/${id}`, data),
}

/**
 * Finance API endpoints
 */
export const financeApi = {
  fees: {
    list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
      apiClient.get('/finance/fees', { params: { page, limit, ...filters } }),
    get: (id: string) => apiClient.get(`/finance/fees/${id}`),
  },
  payments: {
    list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
      apiClient.get('/finance/payments', { params: { page, limit, ...filters } }),
    get: (id: string) => apiClient.get(`/finance/payments/${id}`),
    create: (data: Record<string, unknown>) => apiClient.post('/finance/payments', data),
  },
  receipts: {
    list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
      apiClient.get('/finance/receipts', { params: { page, limit, ...filters } }),
    get: (id: string) => apiClient.get(`/finance/receipts/${id}`),
  },
}

/**
 * Events API endpoints
 */
export const eventsApi = {
  list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
    apiClient.get('/events', { params: { page, limit, ...filters } }),
  get: (id: string) => apiClient.get(`/events/${id}`),
  create: (data: Record<string, unknown>) => apiClient.post('/events', data),
  update: (id: string, data: Record<string, unknown>) => apiClient.put(`/events/${id}`, data),
  delete: (id: string) => apiClient.delete(`/events/${id}`),
}

/**
 * Announcements API endpoints
 */
export const announcementsApi = {
  list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
    apiClient.get('/announcements', { params: { page, limit, ...filters } }),
  get: (id: string) => apiClient.get(`/announcements/${id}`),
  create: (data: Record<string, unknown>) => apiClient.post('/announcements', data),
  update: (id: string, data: Record<string, unknown>) =>
    apiClient.put(`/announcements/${id}`, data),
  delete: (id: string) => apiClient.delete(`/announcements/${id}`),
}

/**
 * Admissions API endpoints
 */
export const admissionsApi = {
  list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
    apiClient.get('/admissions', { params: { page, limit, ...filters } }),
  get: (id: string) => apiClient.get(`/admissions/${id}`),
  create: (data: Record<string, unknown>) => apiClient.post('/admissions', data),
  update: (id: string, data: Record<string, unknown>) =>
    apiClient.put(`/admissions/${id}`, data),
}

/**
 * Risk Dashboard API endpoints
 */
export const riskApi = {
  list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
    apiClient.get('/risk', { params: { page, limit, ...filters } }),
  get: (id: string) => apiClient.get(`/risk/${id}`),
  create: (data: Record<string, unknown>) => apiClient.post('/risk', data),
  update: (id: string, data: Record<string, unknown>) => apiClient.put(`/risk/${id}`, data),
}

/**
 * Reports API endpoints
 */
export const reportsApi = {
  dashboard: () => apiClient.get('/reports/dashboard'),
  attendance: (filters?: Record<string, unknown>) =>
    apiClient.get('/reports/attendance', { params: filters }),
  grades: (filters?: Record<string, unknown>) =>
    apiClient.get('/reports/grades', { params: filters }),
  finance: (filters?: Record<string, unknown>) =>
    apiClient.get('/reports/finance', { params: filters }),
}

/**
 * Users API endpoints
 */
export const usersApi = {
  list: (page = 1, limit = 10, filters?: Record<string, unknown>) =>
    apiClient.get('/users', { params: { page, limit, ...filters } }),
  get: (id: string) => apiClient.get(`/users/${id}`),
  create: (data: Record<string, unknown>) => apiClient.post('/users', data),
  update: (id: string, data: Record<string, unknown>) => apiClient.put(`/users/${id}`, data),
  delete: (id: string) => apiClient.delete(`/users/${id}`),
}

export default apiClient
