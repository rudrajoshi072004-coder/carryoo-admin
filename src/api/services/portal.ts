import { api, fetchAllPages, getApiErrorMessage, isForbidden, unwrapList, unwrapRecord } from '../client'
import { isUnknown } from '../pagination'
import { cachedQuery, invalidateCache } from '../../lib/queryCache'
import type { PortalDocumentReviewStatus } from './documentReview'
import { listZoneDriverLocations } from './serviceZones'

export type PortalOverview = {
  total_bookings: number
  active_bookings: number
  completed_bookings: number
  cancelled_bookings: number
  estimated_revenue: string
  vehicle_types_active: number
  total_customers: number
  total_drivers: number
}

export type PortalDriverRow = {
  id: string
  display_id?: string
  user_id: string | null
  name: string
  owner_name?: string
  phone: string
  account_phone?: string
  driver_phone?: string
  email?: string
  city: string
  status: string
  kyc_status?: string
  onboarding_completed?: boolean
  vehicle_category: string
  vehicle_type?: string
  vehicle_number?: string
  vehicle_body_type?: string
  fuel_type?: string
  rating: string
  rating_count?: number
  total_trips?: number
  wallet_balance?: string
  joined_at?: string | null
  registered_at?: string | null
  registration_status?: 'new' | 'kyc_pending' | 'approved' | 'rejected'
  is_favorite?: boolean
  is_blocked?: boolean
  block_reason?: string
  is_temporarily_suspended?: boolean
  active_suspension?: PortalUserSuspension | null
  documents?: Array<{
    id?: string
    type: string
    document_type?: string
    number: string
    status: string
    expiry: string
    file_url?: string | null
    url?: string | null
    rejection_reason?: string
  }>
  vehicle_details?: {
    make: string
    model: string
    year: string
    color: string
    plate: string
    insurance: string
    fitness: string
  }
}

export type PortalCustomerRow = {
  id: string
  phone: string
  name: string
  city: string
  bookings_count: number
  is_flagged?: boolean
  abuse_flags_count?: number
  highest_severity?: 'warning' | 'high' | 'review' | null
  is_blocked?: boolean
  block_reason?: string
  is_temporarily_suspended?: boolean
  active_suspension?: PortalUserSuspension | null
}

export type FlaggedCustomerRow = {
  flag_id: string
  customer_id: string
  customer_name: string
  customer_phone: string
  customer_city: string
  customer_status: string
  rule_identifier: string
  rule_label: string
  severity: 'warning' | 'high' | 'review'
  status: 'active' | 'reviewed' | 'resolved' | 'dismissed'
  cancellations_24h: number
  cancellations_7d: number
  total_bookings: number
  customer_cancellations: number
  driver_cancellations: number
  completed_bookings: number
  cancellation_rate: string
  last_cancelled_at: string | null
  created_at: string | null
  reviewed_at: string | null
  reviewed_by_phone: string | null
  admin_notes: string
  recent_history: Array<{
    booking_id: string
    cancelled_at: string | null
    from_state: string
    reason: string
  }>
}

export type PortalAuditLogRow = {
  id: string
  action: string
  actor: string
  detail: string
  created_at: string | null
}

async function tryPortal<T>(
  path: string,
  method: 'get' | 'patch' = 'get',
  body?: unknown,
): Promise<{ data: T | null; denied: boolean; unavailable: boolean }> {
  try {
    if (method === 'patch') {
      const { data } = await api.patch<T>(path, body)
      return { data, denied: false, unavailable: false }
    }
    const { data } = await api.get<T>(path)
    return { data, denied: false, unavailable: false }
  } catch (error) {
    if (isForbidden(error)) {
      return { data: null, denied: true, unavailable: false }
    }
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      return { data: null, denied: false, unavailable: true }
    }
    throw error
  }
}

export async function fetchPortalOverview(): Promise<PortalOverview | null> {
  return cachedQuery('GET:/admin/portal/overview', async () => {
    const result = await tryPortal<PortalOverview>('/admin/portal/overview/')
    return result.data
  })
}

export type PortalDriversResult = {
  rows: PortalDriverRow[]
  denied: boolean
  unavailable: boolean
}

export async function fetchPortalDrivers(): Promise<PortalDriversResult> {
  return cachedQuery('GET:/admin/portal/drivers', async () => {
    const result = await tryPortal<{ results?: PortalDriverRow[] } | PortalDriverRow[]>(
      '/admin/portal/drivers/',
    )
    if (result.denied) {
      return { rows: [], denied: true, unavailable: false }
    }
    if (result.unavailable || !result.data) {
      return { rows: [], denied: false, unavailable: true }
    }
    return { rows: unwrapList<PortalDriverRow>(result.data), denied: false, unavailable: false }
  })
}

export async function fetchPortalCustomers(): Promise<PortalCustomerRow[]> {
  return cachedQuery('GET:/admin/portal/customers', async () => {
    const result = await tryPortal<{ results?: PortalCustomerRow[] } | PortalCustomerRow[]>(
      '/admin/portal/customers/',
    )
    if (!result.data) return []
    return unwrapList<PortalCustomerRow>(result.data)
  })
}

export async function fetchPortalFlaggedCustomers(
  status = 'active',
  filters?: { severity?: string; search?: string },
): Promise<FlaggedCustomerRow[]> {
  const params = new URLSearchParams({ status })
  if (filters?.severity && filters.severity !== 'all') params.set('severity', filters.severity)
  if (filters?.search?.trim()) params.set('search', filters.search.trim())
  const result = await tryPortal<{ results?: FlaggedCustomerRow[] } | FlaggedCustomerRow[]>(
    `/admin/portal/customers/flagged/?${params.toString()}`,
  )
  if (!result.data) return []
  return unwrapList<FlaggedCustomerRow>(result.data)
}

export async function reviewPortalFlaggedCustomer(
  flagId: string,
  action: 'review' | 'dismiss' | 'resolve',
  notes = '',
): Promise<{ success: boolean; data?: unknown }> {
  try {
    const { data } = await api.post(`/admin/portal/customers/flagged/${flagId}/action/`, {
      action,
      notes,
    })
    invalidateCache('GET:/admin/portal/customers')
    return { success: true, data }
  } catch (err) {
    return { success: false, data: err }
  }
}

export async function fetchPortalSettings(): Promise<Record<string, unknown> | null> {
  const result = await tryPortal<Record<string, unknown>>('/admin/portal/settings/')
  return result.data
}

export async function savePortalSettings(payload: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const result = await tryPortal<Record<string, unknown>>('/admin/portal/settings/', 'patch', payload)
  return result.data
}

function isPortalAuditLogRow(item: unknown): item is PortalAuditLogRow {
  return Boolean(item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string')
}

export async function fetchPortalAuditLogsPage(params?: {
  page?: number
  page_size?: number
  module?: string
  action?: string
  search?: string
}): Promise<{ count: number; next: string | null; previous: string | null; results: PortalAuditLogRow[] }> {
  const qs = new URLSearchParams()
  if (params?.page) qs.set('page', String(params.page))
  if (params?.page_size) qs.set('page_size', String(params.page_size))
  if (params?.module && params.module !== 'all') qs.set('module', params.module)
  if (params?.action && params.action !== 'all') qs.set('action', params.action)
  if (params?.search?.trim()) qs.set('search', params.search.trim())
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const result = await tryPortal<{
    count?: number
    next?: string | null
    previous?: string | null
    results?: PortalAuditLogRow[]
  }>(`/admin/portal/audit-logs/${suffix}`)
  if (!result.data) return { count: 0, next: null, previous: null, results: [] }
  const rows = Array.isArray(result.data.results) ? result.data.results : []
  return {
    count: typeof result.data.count === 'number' ? result.data.count : rows.length,
    next: result.data.next ?? null,
    previous: result.data.previous ?? null,
    results: rows,
  }
}

export async function fetchPortalAuditLogs(): Promise<PortalAuditLogRow[]> {
  try {
    return await fetchAllPages<PortalAuditLogRow>(
      '/admin/portal/audit-logs/',
      { page_size: 100 },
      isPortalAuditLogRow,
      (row) => row.id,
    )
  } catch (error) {
    if (isForbidden(error)) return []
    return []
  }
}

export type AbuseAdminActionRow = {
  id: string
  action: string
  actor_name: string
  actor_phone: string | null
  customer_id: string | null
  customer_name: string
  customer_phone: string | null
  flag_id: string | null
  reason: string
  created_at: string | null
}

export async function fetchAbuseAdminActions(filters: {
  action?: string
  customer?: string
  flag?: string
  start?: string
  end?: string
  page?: number
}): Promise<{ count: number; page: number; page_size: number; results: AbuseAdminActionRow[] }> {
  const params = new URLSearchParams()
  if (filters.action && filters.action !== 'all') params.set('action', filters.action)
  if (filters.customer?.trim()) params.set('customer', filters.customer.trim())
  if (filters.flag?.trim()) params.set('flag', filters.flag.trim())
  if (filters.start) params.set('start', filters.start)
  if (filters.end) params.set('end', filters.end)
  params.set('page', String(filters.page || 1))
  params.set('page_size', '25')
  const result = await tryPortal<{
    count: number
    page: number
    page_size: number
    results: AbuseAdminActionRow[]
  }>(`/admin/portal/abuse-actions/?${params.toString()}`)
  if (result.denied || result.unavailable || !result.data) {
    throw new Error('Abuse action history is unavailable.')
  }
  return result.data
}

export async function fetchDriverLocations(): Promise<unknown[] | null> {
  return cachedQuery(
    'GET:/tracking/driver-locations',
    async () => {
      try {
        return await listZoneDriverLocations()
      } catch (error) {
        if (isForbidden(error)) return null
        throw error
      }
    },
    8_000,
  )
}

export async function fetchWallets(): Promise<unknown[]> {
  return fetchAllPages<unknown>('/wallets/', { page_size: 200 }, isUnknown, (wallet) => {
    if (typeof wallet !== 'object' || wallet === null || !('id' in wallet) || typeof wallet.id !== 'string') {
      throw new Error('The wallet endpoint returned a row without an id.')
    }
    return wallet.id
  })
}

export async function fetchWalletTransactions(): Promise<unknown[]> {
  return fetchAllPages<unknown>('/wallet-transactions/', { page_size: 200 }, isUnknown, (transaction) => {
    if (
      typeof transaction !== 'object' ||
      transaction === null ||
      !('id' in transaction) ||
      typeof transaction.id !== 'string'
    ) {
      throw new Error('The wallet transaction endpoint returned a row without an id.')
    }
    return transaction.id
  })
}

export async function createPortalDriver(payload: {
  phone: string
  password: string
}): Promise<PortalDriverRow> {
  const { data } = await api.post('/admin/portal/drivers/', payload)
  return unwrapRecord<PortalDriverRow>(data)
}

export async function updatePortalDriver(
  driverId: string,
  payload: { kyc_status?: string; is_online?: boolean; is_favorite?: boolean },
): Promise<PortalDriverRow | null> {
  const result = await tryPortal<PortalDriverRow>(`/admin/portal/drivers/${driverId}/`, 'patch', payload)
  return result.data
}

export type PortalDocumentReviewResult = {
  id: string
  status: string
  rejection_reason?: string
}

/**
 * Persist approve/reject for one driver document.
 * PATCH /admin/portal/drivers/{driverId}/documents/{docId}/
 */
export type PortalVerificationCheck = {
  id: string
  service_type: string
  provider: string
  provider_reference: string
  status: 'pending' | 'verified' | 'mismatch' | 'failed'
  name_matched: boolean | null
  name_match_score: string | null
  document_expiry: string | null
  mismatch_reason: string
  error_code: string
  attempt_count: number
  verified_at: string | null
}

export async function verifyPortalDriverSecureId(
  driverId: string,
  payload:
    | { action?: 'verify' | 'retry'; service_type: string; params?: Record<string, unknown> }
    | { action: 'manual_review'; check_id: string; status: 'verified' | 'mismatch' | 'failed'; note?: string },
): Promise<{ verification_checks: PortalVerificationCheck[] }> {
  const { data } = await api.post(`/admin/portal/drivers/${driverId}/verify-kyc/`, payload)
  return unwrapRecord<{ verification_checks: PortalVerificationCheck[] }>(data)
}

export async function reviewPortalDocument(
  driverId: string,
  documentId: string,
  payload: { status: PortalDocumentReviewStatus; rejection_reason?: string },
): Promise<PortalDocumentReviewResult> {
  if (!driverId.trim() || !documentId.trim()) {
    throw new Error('Driver and document identifiers are required.')
  }
  try {
    const { data } = await api.patch<PortalDocumentReviewResult>(
      `/admin/portal/drivers/${driverId}/documents/${documentId}/`,
      payload,
    )
    invalidateCache('GET:/admin/portal/drivers')
    invalidateCache('view:/documents')
    return unwrapRecord<PortalDocumentReviewResult>(data)
  } catch (error) {
    throw new Error(getApiErrorMessage(error))
  }
}

export type PortalActorSummary = {
  id: string
  phone: string
  name: string
  role: string
}

export type PortalSuspensionCategory =
  | 'behavior_misconduct'
  | 'safety_incident'
  | 'abuse_fraud'
  | 'cancellation_abuse'
  | 'operational_disruption'
  | 'other'

export type PortalSuspensionEscalation = {
  id: string
  suspension_id: string
  user_id: string
  user: PortalActorSummary | null
  requested_by: PortalActorSummary | null
  requested_by_role: string
  requested_additional_hours: number
  reason: string
  incident_reference: string
  support_ticket_id: string | null
  support_ticket_code: string
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'expired'
  reviewed_by: PortalActorSummary | null
  reviewed_by_role: string
  reviewed_at: string | null
  decision_reason: string
  approved_additional_hours: number | null
  previous_expires_at: string | null
  approved_expires_at: string | null
  created_at: string | null
  suspension?: PortalUserSuspension
}

export type PortalUserSuspension = {
  id: string
  user_id: string
  user: PortalActorSummary | null
  category: PortalSuspensionCategory
  category_label: string
  reason: string
  internal_notes: string
  incident_reference: string
  support_ticket_id: string | null
  support_ticket_code: string
  initiated_by: PortalActorSummary | null
  initiated_by_role: string
  suspension_type: 'temporary_24h' | 'extended'
  status: 'active' | 'expired' | 'lifted'
  duration_hours: number
  starts_at: string | null
  expires_at: string | null
  remaining_seconds: number
  expired_at: string | null
  lifted_at: string | null
  lifted_by: PortalActorSummary | null
  lift_reason: string
  city_snapshot: string
  pending_escalation: PortalSuspensionEscalation | null
  escalations: PortalSuspensionEscalation[]
  created_at: string | null
}

export type PortalSuspensionAuditEvent = {
  id: string
  suspension_id: string
  escalation_id: string | null
  user_id: string
  actor: PortalActorSummary | null
  event_type: string
  reason: string
  previous_expires_at: string | null
  new_expires_at: string | null
  metadata: Record<string, unknown>
  created_at: string | null
}

export type PortalSuspensionPolicy = {
  max_ops_temporary_hours: number
  max_extended_additional_hours: number
  repeat_cooldown_days: number
}

export type PortalBlockEvent = {
  id: string
  user_id: string
  action: 'block' | 'unblock'
  reason: string
  actor_id: string | null
  actor_phone: string | null
  created_at: string | null
}

export type PortalBlockStatus = {
  user_id: string
  phone: string
  role: string
  name: string
  is_blocked: boolean
  block_reason: string
  blocked_at: string | null
  blocked_by_phone: string | null
  is_temporarily_suspended?: boolean
  active_suspension?: PortalUserSuspension | null
  history: PortalBlockEvent[]
  suspensions?: PortalUserSuspension[]
  suspension_audit_events?: PortalSuspensionAuditEvent[]
  policy?: PortalSuspensionPolicy
}

export async function fetchPortalUserBlockStatus(userId: string): Promise<PortalBlockStatus> {
  const { data } = await api.get<PortalBlockStatus>(`/admin/portal/users/${userId}/block-status/`)
  return data
}

export type PortalUserBlockRow = Omit<
  PortalBlockStatus,
  'history' | 'suspensions' | 'suspension_audit_events' | 'policy'
>

export async function searchPortalUsers(search: string, blocked?: boolean): Promise<PortalUserBlockRow[]> {
  const { data } = await api.get<{ results: PortalUserBlockRow[]; count?: number }>('/admin/portal/users/', {
    params: {
      search,
      ...(blocked === undefined ? {} : { blocked: blocked ? '1' : '0' }),
    },
  })
  return data.results ?? []
}

function invalidateModerationCaches() {
  invalidateCache('GET:/admin/portal/customers')
  invalidateCache('GET:/admin/portal/drivers')
  invalidateCache('GET:/admin/portal/users')
  invalidateCache('GET:/admin/portal/suspensions')
}

async function postUserBlockAction(userId: string, action: 'block' | 'unblock', reason: string) {
  try {
    const { data } = await api.post<PortalBlockStatus>(`/admin/portal/users/${userId}/${action}/`, { reason })
    invalidateModerationCaches()
    return data
  } catch (error) {
    throw new Error(getApiErrorMessage(error))
  }
}

export function blockPortalUser(userId: string, reason: string) {
  return postUserBlockAction(userId, 'block', reason)
}

export function unblockPortalUser(userId: string, reason: string) {
  return postUserBlockAction(userId, 'unblock', reason)
}

export async function suspendPortalUser(
  userId: string,
  payload: {
    category: PortalSuspensionCategory
    duration_hours: number
    reason: string
    internal_notes?: string
    incident_reference?: string
    support_ticket_id?: string
  },
): Promise<PortalBlockStatus & { suspension: PortalUserSuspension }> {
  try {
    const { data } = await api.post<PortalBlockStatus & { suspension: PortalUserSuspension }>(
      `/admin/portal/users/${userId}/suspend/`,
      payload,
    )
    invalidateModerationCaches()
    return data
  } catch (error) {
    throw new Error(getApiErrorMessage(error))
  }
}

export async function escalatePortalUserSuspension(
  userId: string,
  payload: {
    additional_hours: number
    reason: string
    suspension_id?: string
    incident_reference?: string
    support_ticket_id?: string
  },
): Promise<{ escalation: PortalSuspensionEscalation }> {
  try {
    const { data } = await api.post<{ escalation: PortalSuspensionEscalation }>(
      `/admin/portal/users/${userId}/escalate/`,
      payload,
    )
    invalidateModerationCaches()
    return data
  } catch (error) {
    throw new Error(getApiErrorMessage(error))
  }
}

export async function reviewPortalSuspensionEscalation(
  escalationId: string,
  payload: {
    decision: 'approve' | 'reject'
    decision_reason: string
    approved_additional_hours?: number
  },
): Promise<{ escalation: PortalSuspensionEscalation; suspension: PortalUserSuspension }> {
  try {
    const { data } = await api.post<{ escalation: PortalSuspensionEscalation; suspension: PortalUserSuspension }>(
      `/admin/portal/suspensions/escalations/${escalationId}/review/`,
      payload,
    )
    invalidateModerationCaches()
    return data
  } catch (error) {
    throw new Error(getApiErrorMessage(error))
  }
}

export async function reinstatePortalUser(
  userId: string,
  reason: string,
): Promise<PortalBlockStatus & { suspension: PortalUserSuspension }> {
  try {
    const { data } = await api.post<PortalBlockStatus & { suspension: PortalUserSuspension }>(
      `/admin/portal/users/${userId}/reinstate/`,
      { reason },
    )
    invalidateModerationCaches()
    return data
  } catch (error) {
    throw new Error(getApiErrorMessage(error))
  }
}

export async function fetchPortalSuspensions(params?: {
  status?: string
  search?: string
  city?: string
}): Promise<{ results: PortalUserSuspension[]; policy?: PortalSuspensionPolicy }> {
  const { data } = await api.get<{
    count?: number
    results?: PortalUserSuspension[]
    policy?: PortalSuspensionPolicy
  }>('/admin/portal/suspensions/', { params })
  return { results: data.results ?? [], policy: data.policy }
}

export async function fetchPortalSuspensionEscalations(params?: {
  status?: string
  city?: string
}): Promise<PortalSuspensionEscalation[]> {
  const { data } = await api.get<{ count?: number; results?: PortalSuspensionEscalation[] }>(
    '/admin/portal/suspensions/escalations/',
    { params },
  )
  return data.results ?? []
}

export type FleetOwnerRow = {
  id: string
  business_name: string
  owner_full_name?: string
  phone?: string
  city?: string
  kyc_status: string
  kyc_rejection_reason: string
  driver_count: number
  vehicle_count: number
  document_count?: number
  approval_available: boolean
}

export type FleetDecisionFlags = {
  can_approve_owner_kyc: boolean
  can_reject_owner_kyc: boolean
  can_approve_documents: boolean
  can_reject_documents: boolean
}

export async function fetchFleetOwners(params: { q?: string; kyc_status?: string }): Promise<{
  owners: FleetOwnerRow[]
  flags: FleetDecisionFlags
}> {
  const { data } = await api.get('/admin/portal/fleet-owners/', { params })
  const payload = unwrapRecord<{ owners: FleetOwnerRow[] } & FleetDecisionFlags>(data)
  return {
    owners: payload.owners ?? [],
    flags: {
      can_approve_owner_kyc: Boolean(payload.can_approve_owner_kyc),
      can_reject_owner_kyc: Boolean(payload.can_reject_owner_kyc),
      can_approve_documents: Boolean(payload.can_approve_documents),
      can_reject_documents: Boolean(payload.can_reject_documents),
    },
  }
}

export async function decideFleetOwnerKyc(id: string, action: 'approve' | 'reject', reason?: string): Promise<void> {
  await api.post(`/admin/portal/fleet-owners/${id}/kyc/${action}/`, reason ? { reason } : {})
}

export async function decideFleetDocument(id: string, action: 'approve' | 'reject', reason?: string): Promise<void> {
  await api.post(`/admin/portal/fleet-vehicle-documents/${id}/${action}/`, reason ? { reason } : {})
}

export async function fetchFleetOwnerDocumentUrl(ownerId: string, documentId: string): Promise<string | null> {
  const { data } = await api.get(`/admin/portal/fleet-owners/${ownerId}/documents/${documentId}/access/`)
  const payload = unwrapRecord<{ download_url?: string | null }>(data)
  return payload.download_url ?? null
}

export async function openFleetOwnerDocument(ownerId: string, documentId: string): Promise<void> {
  const url = await fetchFleetOwnerDocumentUrl(ownerId, documentId)
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
}

export async function fetchFleetOwnerDetail(id: string): Promise<Record<string, unknown>> {
  const { data } = await api.get(`/admin/portal/fleet-owners/${id}/`)
  return unwrapRecord<Record<string, unknown>>(data)
}

export async function fetchFleetVehicleDocuments(status?: string): Promise<Record<string, unknown>[]> {
  const { data } = await api.get('/admin/portal/fleet-vehicle-documents/', {
    params: status ? { status } : undefined,
  })
  const payload = unwrapRecord<{ documents: Record<string, unknown>[] }>(data)
  return payload.documents ?? []
}

export async function openFleetDocument(id: string): Promise<void> {
  const { data } = await api.get(`/admin/portal/fleet-vehicle-documents/${id}/access/`)
  const payload = unwrapRecord<{ download_url?: string | null }>(data)
  if (payload.download_url) window.open(payload.download_url, '_blank', 'noopener,noreferrer')
}

export async function fetchAuditLogsLegacy(): Promise<unknown[] | null> {
  try {
    const { data } = await api.get('/admin/audit-logs/')
    return unwrapList<unknown>(data)
  } catch (error) {
    if (isForbidden(error)) return null
    throw error
  }
}
