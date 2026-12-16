import { api } from '../client'
import type { LoginResponse } from '../types'

function normalizePhone(phone: string): string {
  const normalized = phone.replace(/\D/g, '')
  return normalized.startsWith('91') ? `+${normalized}` : `+91${normalized}`
}

export async function loginWithPassword(phone: string, password: string): Promise<LoginResponse> {
  const { data } = await api.post<LoginResponse>('/auth/login/password', {
    phone: normalizePhone(phone),
    password,
  })
  return data
}

/** Admin portal login — backend promotes bootstrap phones and enforces admin role. */
export async function loginForAdmin(phone: string, password: string): Promise<LoginResponse> {
  const { data } = await api.post<LoginResponse>('/auth/login/admin', {
    phone: normalizePhone(phone),
    password,
  })
  return data
}

export async function fetchMe() {
  const { data } = await api.get('/auth/me')
  return data
}

const GENERIC_RECOVERY_MESSAGE =
  'If an eligible account exists, password reset instructions will be sent to the registered email address.'

export async function requestAdminPasswordRecovery(email: string): Promise<string> {
  const { data } = await api.post<{ message?: string; data?: { detail?: string } }>(
    '/auth/admin/forgot-password',
    { email: email.trim() },
  )
  return data.message || data.data?.detail || GENERIC_RECOVERY_MESSAGE
}

export async function resetAdminPassword(token: string, password: string): Promise<string> {
  const { data } = await api.post<{ message?: string; data?: { detail?: string } }>(
    '/auth/admin/reset-password',
    { token, password },
  )
  return data.message || data.data?.detail || 'Password updated. Please sign in on the Admin Portal.'
}

export async function logoutForAdmin(refresh: string | null): Promise<void> {
  if (!refresh) return
  await api.post('/auth/logout', { refresh })
}
