import axios from 'axios'
import { API_BASE_URL, api } from '../client'
import type {
  AdminUsersMeta,
  ApiEnvelope,
  CanonicalAdminRoleCode,
  CityAssignmentRecord,
  EmployeeActivityLog,
  EmployeeCreatePayload,
  EmployeeDetail,
  EmployeeInviteResponse,
  EmployeeListItem,
  EmployeeRevokeInviteResponse,
  Paginated,
} from '../types'

export type ListEmployeesParams = {
  role?: string
  search?: string
  account_status?: string
  invitation_status?: string
  page?: number
  page_size?: number
}

export type UpdateEmployeePayload = {
  full_name?: string
  email?: string
  city?: string
}

export type ChangeEmployeeRolePayload = {
  role: CanonicalAdminRoleCode | string
  reason?: string
}

export type UpdateEmployeePermissionsPayload = {
  allow: string[]
  deny: string[]
  reason?: string
}

export type DeactivateEmployeePayload = {
  reason: string
}

export type EmployeeReasonPayload = {
  reason?: string
}

export async function fetchAdminUsersMeta(): Promise<AdminUsersMeta> {
  const { data } = await api.get<AdminUsersMeta>('/admin/portal/admin-users/meta/')
  return data
}

export async function listEmployees(params: ListEmployeesParams = {}): Promise<Paginated<EmployeeListItem>> {
  const cleanParams: Record<string, string | number> = {}
  if (params.role && params.role !== 'all') cleanParams.role = params.role
  if (params.search?.trim()) cleanParams.search = params.search.trim()
  if (params.account_status && params.account_status !== 'all') {
    cleanParams.account_status = params.account_status
  }
  if (params.invitation_status && params.invitation_status !== 'all') {
    cleanParams.invitation_status = params.invitation_status
  }
  if (params.page) cleanParams.page = params.page
  if (params.page_size) cleanParams.page_size = params.page_size

  const { data } = await api.get<Paginated<EmployeeListItem>>('/admin/portal/admin-users/', {
    params: cleanParams,
  })
  return data
}

export async function createEmployee(payload: EmployeeCreatePayload): Promise<EmployeeInviteResponse> {
  const { data } = await api.post<EmployeeInviteResponse>('/admin/portal/admin-users/', payload)
  return data
}

export async function getEmployeeDetail(employeeId: string): Promise<EmployeeDetail> {
  const { data } = await api.get<EmployeeDetail>(`/admin/portal/admin-users/${employeeId}/`)
  return data
}

export async function updateEmployee(
  employeeId: string,
  payload: UpdateEmployeePayload,
): Promise<EmployeeDetail> {
  const { data } = await api.patch<EmployeeDetail>(`/admin/portal/admin-users/${employeeId}/`, payload)
  return data
}

export async function changeEmployeeRole(
  employeeId: string,
  payload: ChangeEmployeeRolePayload,
): Promise<EmployeeDetail> {
  const { data } = await api.post<EmployeeDetail>(`/admin/portal/admin-users/${employeeId}/role/`, payload)
  return data
}

export async function updateEmployeePermissions(
  employeeId: string,
  payload: UpdateEmployeePermissionsPayload,
): Promise<EmployeeDetail> {
  const { data } = await api.post<EmployeeDetail>(
    `/admin/portal/admin-users/${employeeId}/permissions/`,
    payload,
  )
  return data
}

export async function resendEmployeeInvite(employeeId: string): Promise<EmployeeInviteResponse> {
  const { data } = await api.post<EmployeeInviteResponse>(
    `/admin/portal/admin-users/${employeeId}/resend-invite/`,
    {},
  )
  return data
}

export async function revokeEmployeeInvite(
  employeeId: string,
  payload: EmployeeReasonPayload = {},
): Promise<EmployeeRevokeInviteResponse> {
  const { data } = await api.post<EmployeeRevokeInviteResponse>(
    `/admin/portal/admin-users/${employeeId}/revoke-invite/`,
    payload,
  )
  return data
}

export async function activateEmployee(
  employeeId: string,
  payload: EmployeeReasonPayload = {},
): Promise<EmployeeDetail> {
  const { data } = await api.post<EmployeeDetail>(`/admin/portal/admin-users/${employeeId}/activate/`, payload)
  return data
}

export async function deactivateEmployee(
  employeeId: string,
  payload: DeactivateEmployeePayload,
): Promise<EmployeeDetail> {
  const { data } = await api.post<EmployeeDetail>(`/admin/portal/admin-users/${employeeId}/deactivate/`, payload)
  return data
}

export async function revokeEmployeeSessions(
  employeeId: string,
  payload: EmployeeReasonPayload = {},
): Promise<EmployeeDetail> {
  const { data } = await api.post<EmployeeDetail>(
    `/admin/portal/admin-users/${employeeId}/revoke-sessions/`,
    payload,
  )
  return data
}

export async function fetchEmployeeActivity(
  employeeId: string,
  params: { page?: number; page_size?: number } = {},
): Promise<Paginated<EmployeeActivityLog>> {
  const { data } = await api.get<Paginated<EmployeeActivityLog>>(
    `/admin/portal/admin-users/${employeeId}/activity/`,
    { params },
  )
  return data
}

export type EmployeeCityAssignmentMutationResponse = {
  assignment: CityAssignmentRecord
  employee: EmployeeDetail
}

export async function assignEmployeeCity(
  employeeId: string,
  payload: { city_name: string; notes?: string },
): Promise<EmployeeCityAssignmentMutationResponse> {
  const { data } = await api.post<EmployeeCityAssignmentMutationResponse>(
    `/admin/portal/admin-users/${employeeId}/city-assignments/`,
    payload,
  )
  return data
}

export async function revokeEmployeeCity(
  employeeId: string,
  assignmentId: string,
  payload: { reason?: string } = {},
): Promise<EmployeeCityAssignmentMutationResponse> {
  const { data } = await api.post<EmployeeCityAssignmentMutationResponse>(
    `/admin/portal/admin-users/${employeeId}/city-assignments/${assignmentId}/revoke/`,
    payload,
  )
  return data
}

/** Public unauthenticated invite acceptance — never attaches stored bearer tokens. */
export async function acceptEmployeeInvitation(
  token: string,
  password: string,
): Promise<{ detail: string }> {
  const res = await axios.post<ApiEnvelope<{ detail: string }> | { detail: string }>(
    `${API_BASE_URL}/auth/admin/accept-invite`,
    { token, password },
    {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    },
  )
  const raw = res.data as Record<string, unknown>
  if (raw && typeof raw === 'object' && 'data' in raw && raw.data && typeof raw.data === 'object') {
    return raw.data as { detail: string }
  }
  return res.data as { detail: string }
}
