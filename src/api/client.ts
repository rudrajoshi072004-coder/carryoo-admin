import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { reportAdminException, shouldReportHttpStatus } from '@/lib/monitoring'
import { invalidateCache } from '@/lib/queryCache'
import type { ApiEnvelope } from './types'
import { collectPaginatedResults, type TypeGuard } from './pagination'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() ||
  'https://nashik-flow-backend-production.up.railway.app/api/v1'

const TOKEN_KEY = 'carryoo_admin_access'
const REFRESH_KEY = 'carryoo_admin_refresh'
const USER_KEY = 'carryoo_admin_user'
const SESSION_NOTICE_KEY = 'carryoo_admin_session_notice'

export const SESSION_INVALIDATED_EVENT = 'carryoo:session-invalidated'
export const ACCESS_TOKEN_UPDATED_EVENT = 'carryoo:access-token-updated'

let loggingOut = false
let sessionEpoch = 0
let refreshInFlight: Promise<string | null> | null = null

export function setLoggingOut(value: boolean): void {
  loggingOut = value
}

export function bumpSessionEpoch(): number {
  sessionEpoch += 1
  return sessionEpoch
}

export function getSessionEpoch(): number {
  return sessionEpoch
}

export function consumeSessionNotice(): string | null {
  try {
    const notice = sessionStorage.getItem(SESSION_NOTICE_KEY)
    if (notice) {
      sessionStorage.removeItem(SESSION_NOTICE_KEY)
    }
    return notice
  } catch {
    return null
  }
}

export function invalidateClientSession(notice?: string): void {
  sessionEpoch += 1
  clearSession()
  invalidateCache()
  if (notice) {
    try {
      sessionStorage.setItem(SESSION_NOTICE_KEY, notice)
    } catch {
      // ignore storage errors
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SESSION_INVALIDATED_EVENT, { detail: { notice } }))
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

export async function fetchAllPages<T>(
  path: string,
  params: Record<string, string | number | undefined> | undefined,
  isItem: TypeGuard<T>,
  getItemKey: (item: T) => string,
): Promise<T[]> {
  const startedInSession = sessionEpoch
  return collectPaginatedResults({
    initialUrl: api.getUri({ url: path, params }),
    baseUrl: API_BASE_URL,
    fetchPage: async (url) => {
      if (startedInSession !== sessionEpoch) throw new axios.CanceledError('Admin session changed.')
      const { data } = await api.get<unknown>(url)
      return data
    },
    isItem,
    getItemKey,
  })
}

export function getStoredAccessToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY)
}

export function getStoredUser(): import('./types').AuthUser | null {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as import('./types').AuthUser
  } catch {
    return null
  }
}

function publishAccessToken(access: string): void {
  const previous = localStorage.getItem(TOKEN_KEY)
  localStorage.setItem(TOKEN_KEY, access)
  if (previous !== access && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACCESS_TOKEN_UPDATED_EVENT))
  }
}

export function persistSession(access: string, refresh: string, user: import('./types').AuthUser) {
  publishAccessToken(access)
  localStorage.setItem(REFRESH_KEY, refresh)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(REFRESH_KEY)
  localStorage.removeItem(USER_KEY)
}

function isAuthLifecyclePath(url?: string): boolean {
  if (!url) return false
  return (
    url.includes('/auth/login/') ||
    url.includes('/auth/admin/accept-invite') ||
    url.includes('/auth/admin/forgot-password') ||
    url.includes('/auth/admin/reset-password') ||
    url.includes('/auth/jwt/refresh') ||
    url.includes('/auth/logout')
  )
}

async function performSingleFlightRefresh(expectedEpoch: number): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight
  }

  refreshInFlight = (async () => {
    const refresh = getStoredRefreshToken()
    if (!refresh || expectedEpoch !== sessionEpoch || loggingOut) {
      return null
    }
    try {
      const res = await axios.post<ApiEnvelope<{ access: string; refresh?: string }> | { access: string; refresh?: string }>(
        `${API_BASE_URL}/auth/jwt/refresh`,
        { refresh },
        { headers: { Accept: 'application/json', 'Content-Type': 'application/json' } },
      )
      if (expectedEpoch !== sessionEpoch || loggingOut) {
        return null
      }
      const raw = res.data as Record<string, unknown>
      const payload = (raw && typeof raw === 'object' && 'data' in raw && raw.data && typeof raw.data === 'object'
        ? raw.data
        : raw) as { access?: string; refresh?: string }
      const access = payload?.access
      if (!access) {
        return null
      }
      publishAccessToken(access)
      if (payload.refresh) {
        localStorage.setItem(REFRESH_KEY, payload.refresh)
      }
      return access
    } catch {
      return null
    }
  })().finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}

type TrackedRequestConfig = InternalAxiosRequestConfig & {
  _retried?: boolean
  _sessionEpoch?: number
}

api.interceptors.request.use((config) => {
  const tracked = config as TrackedRequestConfig
  if (tracked._sessionEpoch !== undefined && tracked._sessionEpoch !== sessionEpoch) {
    throw new axios.CanceledError('Admin session changed.')
  }
  tracked._sessionEpoch = sessionEpoch
  const token = getStoredAccessToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  const reqId = `admin-req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  config.headers['X-Request-ID'] = reqId
  const method = (config.method || '').toUpperCase()
  if (['POST', 'PUT', 'PATCH'].includes(method) && !config.headers['X-Idempotency-Key']) {
    config.headers['X-Idempotency-Key'] = `admin-idem-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
  }
  return config
})

api.interceptors.response.use(
  (response) => {
    const tracked = response.config as TrackedRequestConfig
    if (tracked._sessionEpoch !== undefined && tracked._sessionEpoch !== sessionEpoch) {
      throw new axios.CanceledError('Admin session changed.')
    }
    const body = response.data as ApiEnvelope<unknown> | unknown
    if (body && typeof body === 'object' && 'success' in body && (body as ApiEnvelope<unknown>).success === true) {
      response.data = (body as ApiEnvelope<unknown>).data
    }
    return response
  },
  async (error: AxiosError) => {
    const original = error.config as TrackedRequestConfig | undefined
    const status = error.response?.status

    // Disregard late 401/error handling if the session already rotated or logged out.
    if (original?._sessionEpoch !== undefined && original._sessionEpoch !== sessionEpoch) {
      throw error
    }

    if (
      status === 401 &&
      original &&
      !loggingOut &&
      !isAuthLifecyclePath(original.url)
    ) {
      if (original._retried) {
        invalidateClientSession('Your session is no longer valid. Please sign in again.')
        throw error
      }

      const requestEpoch = original._sessionEpoch ?? sessionEpoch
      const refresh = getStoredRefreshToken()
      if (!refresh) {
        invalidateClientSession('Your session has expired. Please sign in again.')
        throw error
      }

      original._retried = true
      const nextAccess = await performSingleFlightRefresh(requestEpoch)
      if (nextAccess && requestEpoch === sessionEpoch) {
        original.headers = original.headers ?? {}
        original.headers.Authorization = `Bearer ${nextAccess}`
        return api.request(original)
      }

      if (requestEpoch === sessionEpoch && !loggingOut) {
        invalidateClientSession('Your session expired or your access changed. Please sign in again.')
      }
    }

    if (shouldReportHttpStatus(status)) {
      reportAdminException(error, 'admin.http')
    }

    throw error
  },
)

export function unwrapRecord<T extends object>(raw: unknown): T {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>
    if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
      return obj.data as T
    }
  }
  return raw as T
}

export function unwrapList<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[]
  if (raw && typeof raw === 'object' && Array.isArray((raw as { results?: T[] }).results)) {
    return (raw as { results: T[] }).results
  }
  return []
}

export function getApiErrorMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Something went wrong'
  }
  const status = error.response?.status
  const data = error.response?.data as Record<string, unknown> | string | undefined

  if (status === 403) {
    if (data && typeof data === 'object') {
      const errors = data.errors as Record<string, unknown> | undefined
      if (typeof errors?.detail === 'string') return errors.detail
      if (typeof data.detail === 'string') return data.detail
      if (typeof data.message === 'string') return data.message
    }
    return 'You do not have permission for this action. Sign in with an authorized account.'
  }
  if (status === 401) {
    if (data && typeof data === 'object' && typeof data.detail === 'string') {
      return data.detail
    }
    return 'Session expired. Please sign in again.'
  }
  if (status === 429) {
    return 'Too many attempts. Please wait a minute and try again.'
  }
  if (typeof data === 'string') {
    const trimmed = data.trim()
    const looksLikeHtml =
      trimmed.startsWith('<') &&
      (/<!doctype\s+html/i.test(trimmed) || /<html[\s>]/i.test(trimmed) || /<body[\s>]/i.test(trimmed))
    if (looksLikeHtml || (status !== undefined && status >= 500)) {
      return status
        ? `Server error (${status}). Please try again shortly.`
        : 'Server error. Please try again shortly.'
    }
    return trimmed ? trimmed.slice(0, 300) : 'Request failed'
  }
  if (data && typeof data === 'object') {
    const errors = data.errors as Record<string, unknown> | undefined
    if (errors?.detail) return String(errors.detail)
    if (typeof data.detail === 'string') return data.detail
    if (typeof data.message === 'string') return data.message

    // Extract DRF field validation errors e.g. { title: ["..."], banner_url: ["..."] }
    const fieldErrors: string[] = []
    for (const [key, val] of Object.entries(data)) {
      if (['success', 'status_code', 'code'].includes(key)) continue
      if (Array.isArray(val)) {
        fieldErrors.push(`${key}: ${val.join(' ')}`)
      } else if (typeof val === 'string') {
        fieldErrors.push(`${key}: ${val}`)
      } else if (val && typeof val === 'object') {
        fieldErrors.push(`${key}: ${JSON.stringify(val)}`)
      }
    }
    if (fieldErrors.length > 0) {
      return fieldErrors.join(' | ')
    }
  }
  return error.message || 'Request failed'
}

export function isForbidden(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 403
}
