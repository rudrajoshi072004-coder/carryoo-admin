import { api } from '../client'
import type { ApiEnvelope } from '../types'

export type GstInvoiceStatus =
  | 'request_received'
  | 'awaiting_eligibility'
  | 'awaiting_ca_approval'
  | 'invoice_created'
  | 'preview_pdf_stored'
  | 'storage_failed'

export interface GstInvoiceQueueItem {
  booking_id: string
  booking_ref: string
  booking_date: string
  booking_state: string
  payment_mode: string
  customer_id: string
  customer_name: string
  billing_name: string
  gstin_masked: string
  has_gstin: boolean
  billing_state: string
  invoice_status: GstInvoiceStatus
  invoice_status_label: string
  ca_approval_pending: boolean
  invoice_number: string | null
  pdf_available: boolean
}

export interface GstInvoiceQueueResponse {
  count: number
  page: number
  page_size: number
  results: GstInvoiceQueueItem[]
}

export interface GstInvoiceAuditItem {
  id: string
  event_type: string
  request_status: string
  created_at: string
  invoice_id: string | null
}

export interface GstInvoiceDetail {
  booking_id: string
  booking_ref: string
  booking_date: string
  booking_state: string
  payment_mode: string
  customer_id: string
  customer_name: string
  billing_snapshot: {
    customer_type: string
    business_name: string
    gstin: string
    gstin_verification_status: string
    billing_address: string
    state: string
    state_code: string
    billing_email: string
  }
  invoice_status: GstInvoiceStatus
  invoice_status_label: string
  ca_approval_pending: boolean
  ca_blocker_message: string
  can_generate_invoice: boolean
  generation_blocked_reason: string
  invoice: {
    id: string
    invoice_number: string
    financial_year: string
    document_type: string
    status: string
    issued_at: string | null
    sac_code: string
    supply_type: string
    commission_including_gst: string
    commission_taxable_value: string
    commission_gst_amount: string
    cgst_amount: string
    sgst_amount: string
    igst_amount: string
    pdf_available: boolean
    preview_only: boolean
    preview_label: string
  } | null
  email_delivery: {
    status: string
    recipient_email_masked: string
    attempt_count: number
    last_attempted_at: string | null
    sent_at: string | null
    failure_code: string
    failure_message: string
    blocked_reason: string
    delivery_enabled: boolean
  }
  audit_events: GstInvoiceAuditItem[]
}

export async function fetchGstInvoiceQueue(params: {
  page?: number
  page_size?: number
  booking_status?: string
  invoice_status?: string
  date_from?: string
  date_to?: string
  search?: string
}): Promise<GstInvoiceQueueResponse> {
  const { data } = await api.get<ApiEnvelope<GstInvoiceQueueResponse>>('/admin/portal/gst-invoices/', {
    params,
  })
  return data.data
}

export async function fetchGstInvoiceDetail(bookingId: string): Promise<GstInvoiceDetail> {
  const { data } = await api.get<ApiEnvelope<GstInvoiceDetail>>(
    `/admin/portal/gst-invoices/${encodeURIComponent(bookingId)}/`
  )
  return data.data
}

export async function fetchGstInvoicePreviewBlob(bookingId: string): Promise<Blob> {
  const response = await api.get<Blob>(
    `/admin/portal/gst-invoices/${encodeURIComponent(bookingId)}/preview/`,
    {
      responseType: 'blob',
      headers: { Accept: 'application/pdf' },
    }
  )
  const blob = response.data
  if (!blob || blob.size === 0) {
    throw new Error('Empty preview PDF response.')
  }
  const ct = (blob.type || '').toLowerCase()
  if (ct && !ct.includes('pdf')) {
    throw new Error(`Unexpected preview content type: ${ct}`)
  }
  return blob.type ? blob : new Blob([blob], { type: 'application/pdf' })
}

export interface GenerateGstInvoiceResult {
  booking_id: string
  invoice_id: string
  invoice_number: string
  financial_year: string
  invoice_status: string
  invoice_created: boolean
  pdf_stored: boolean
  pdf_uploaded: boolean
  pdf_recovered: boolean
  storage_error: string
  pdf_available: boolean
  preview_only: boolean
  preview_label: string
}

export async function generateGstInvoice(bookingId: string): Promise<GenerateGstInvoiceResult> {
  const { data } = await api.post<ApiEnvelope<GenerateGstInvoiceResult>>(
    `/admin/portal/gst-invoices/${encodeURIComponent(bookingId)}/generate/`,
    {}
  )
  return data.data
}

export interface AdminNotificationItem {
  id: string
  category: string
  title: string
  message: string
  payload: {
    event?: string
    booking_id?: string
    booking_ref?: string
    billing_name?: string
    route?: string
    [key: string]: unknown
  }
  is_read: boolean
  read_at: string | null
  created_at: string
}

export interface AdminNotificationsResponse {
  unread_count: number
  count: number
  page: number
  page_size: number
  results: AdminNotificationItem[]
}

export async function fetchAdminNotifications(params?: {
  unread_only?: boolean
  page?: number
  page_size?: number
}): Promise<AdminNotificationsResponse> {
  const { data } = await api.get<ApiEnvelope<AdminNotificationsResponse>>('/admin/portal/notifications/', {
    params,
  })
  return data.data
}

export async function markAdminNotificationRead(
  notificationId: string
): Promise<{ notification: AdminNotificationItem; unread_count: number }> {
  const { data } = await api.post<
    ApiEnvelope<{ notification: AdminNotificationItem; unread_count: number }>
  >(`/admin/portal/notifications/${encodeURIComponent(notificationId)}/read/`, {})
  return data.data
}
