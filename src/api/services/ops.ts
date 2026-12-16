import { api, fetchAllPages, unwrapList } from '../client'
import { parsePaginatedPage } from '../pagination'
import type { DashboardSummary, Paginated, Payout, ServiceZone, SupportTicket } from '../types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMoneyAmount(value: unknown): value is string {
  return typeof value === 'string' && /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value)
}

export type PaymentApiRecord = {
  id: string
  booking: string
  booking_reference: string
  booking_state: string
  customer: string
  customer_phone: string
  customer_name: string
  method: 'cash' | 'upi' | 'card' | 'wallet' | string
  provider: string
  status: 'pending' | 'success' | 'failed' | string
  amount: string
  transaction_ref: string
  gateway_payload?: Record<string, unknown>
  refunded_amount?: string
  refund_status?: string | null
  created_at: string
  updated_at: string
}

export type PayoutApiRecord = Omit<Payout, 'id' | 'amount' | 'status' | 'created_at'> & {
  id: string
  amount: string
  status: string
  created_at: string
  payout_reference?: string
  driver_name?: string
  driver_phone?: string
  masked_destination?: string
  requested_by_phone?: string
  processed_by_phone?: string
  processed_reference?: string
  execution_status?: string
  beneficiary_verification_status?: string
  notes?: string
  updated_at?: string
}

export type RefundApiRecord = {
  id: string
  payment: string
  booking: string
  amount: string
  currency: string
  requested_by: string | null
  requesting_actor: string
  execution_channel: 'original_payment' | 'cash_review' | string
  is_cash_review: boolean
  reason: string
  status: string
  processed_reference: string
  processed_by: string | null
  payment_reference: string
  booking_reference: string
  customer_name: string
  customer_phone: string
  created_at: string
  updated_at: string
}

function isRefundApiRecord(value: unknown): value is RefundApiRecord {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string'
    && isMoneyAmount(value.amount)
    && typeof value.status === 'string'
    && typeof value.payment === 'string'
    && typeof value.booking === 'string'
    && typeof value.created_at === 'string'
  )
}

function isPaymentApiRecord(value: unknown): value is PaymentApiRecord {
  if (!isRecord(value)) return false
  const requiredFields = [
    'id',
    'booking',
    'booking_reference',
    'booking_state',
    'customer',
    'customer_phone',
    'customer_name',
    'method',
    'provider',
    'status',
    'amount',
    'transaction_ref',
    'created_at',
    'updated_at',
  ]
  if (!requiredFields.every((field) => typeof value[field] === 'string')) return false
  if (value.gateway_payload !== undefined && !isRecord(value.gateway_payload)) return false
  if (!isMoneyAmount(value.amount)) return false
  if (value.refunded_amount !== undefined && !isMoneyAmount(value.refunded_amount)) return false
  return value.refund_status === undefined || value.refund_status === null || typeof value.refund_status === 'string'
}

function isPayoutApiRecord(value: unknown): value is PayoutApiRecord {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    !isMoneyAmount(value.amount) ||
    typeof value.status !== 'string' ||
    typeof value.created_at !== 'string'
  ) {
    return false
  }
  const optionalStrings = [
    'payout_reference',
    'driver_name',
    'driver_phone',
    'masked_destination',
    'requested_by_phone',
    'processed_by_phone',
    'processed_reference',
    'execution_status',
    'beneficiary_verification_status',
    'notes',
    'updated_at',
  ]
  return optionalStrings.every((field) => value[field] === undefined || typeof value[field] === 'string')
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await api.get<DashboardSummary>('/admin/ops/dashboard-summary/')
  return data
}

export async function listServiceZones(): Promise<ServiceZone[]> {
  const { data } = await api.get('/service-zones/')
  return unwrapList<ServiceZone>(data)
}

export async function listSupportTickets(): Promise<SupportTicket[]> {
  const { data } = await api.get('/support-tickets/')
  return unwrapList<SupportTicket>(data)
}

export async function listPayments(params?: {
  page?: number
  page_size?: number
  status?: string
  method?: string
  search?: string
}): Promise<Paginated<PaymentApiRecord>> {
  const { data } = await api.get<unknown>('/payments/', { params })
  return parsePaginatedPage(data, isPaymentApiRecord, (payment) => payment.id)
}

export async function listAllPayments(params?: {
  status?: string
  method?: string
  search?: string
}): Promise<PaymentApiRecord[]> {
  return fetchAllPages<PaymentApiRecord>(
    '/payments/',
    { ...params, page_size: 200 },
    isPaymentApiRecord,
    (payment) => payment.id,
  )
}

export async function listPayouts(): Promise<PayoutApiRecord[]> {
  return fetchAllPages<PayoutApiRecord>('/payouts/', { page_size: 200 }, isPayoutApiRecord, (payout) => payout.id)
}

export async function updatePayoutStatus(
  id: string,
  payload: { status: 'approved' | 'rejected'; notes?: string },
) {
  const { data } = await api.post(`/payouts/${id}/update-status/`, payload)
  return data
}

export async function listRefunds(): Promise<RefundApiRecord[]> {
  return fetchAllPages<RefundApiRecord>('/refunds/', { page_size: 200 }, isRefundApiRecord, (refund) => refund.id)
}

export async function updateRefundStatus(
  id: string,
  payload: { status: 'approved' | 'rejected'; reason?: string },
) {
  const { data } = await api.post(`/refunds/${id}/update-status/`, payload)
  return data
}

export async function fetchRefundAudit(id: string) {
  const { data } = await api.get(`/refunds/${id}/audit/`)
  return data
}
