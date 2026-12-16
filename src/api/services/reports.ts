import { api } from '../client'
import type { Paginated } from '../types'

export type BackendReportType =
  | 'revenue'
  | 'drivers'
  | 'customers'
  | 'trips'
  | 'wallet'
  | 'taxes'
  | 'commission'

export type BackendReportFormat = 'csv' | 'xlsx' | 'pdf'

export type BackendDatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'last_month'
  | 'custom'

export type ReportJobRecord = {
  id: string
  report_code: string
  report_type: BackendReportType
  file_format: BackendReportFormat
  status: 'pending' | 'processing' | 'completed' | 'failed'
  requested_by: string
  filter_snapshot: Record<string, string>
  authorized_scope: Record<string, unknown>
  record_count: number
  file_size_bytes: number
  storage_backend: string
  filename: string
  content_type: string
  created_at: string | null
  started_at: string | null
  completed_at: string | null
  expires_at: string | null
  error_message: string
  download_url: string | null
}

export type ReportsMetaResponse = {
  authorized_types: BackendReportType[]
  formats: BackendReportFormat[]
  date_presets: BackendDatePreset[]
  cities: string[]
  vehicle_categories: Array<{ id: string; name: string }>
  timezone: string
}

export type GenerateReportPayload = {
  report_type: BackendReportType
  file_format: BackendReportFormat
  date_preset: BackendDatePreset
  start_date?: string
  end_date?: string
  city?: string
  vehicle_category_id?: string
  booking_status?: string
  payment_status?: string
  payment_method?: string
}

export async function fetchReportsMeta(): Promise<ReportsMetaResponse> {
  const { data } = await api.get<ReportsMetaResponse>('/admin/portal/reports/meta/')
  return data
}

export async function listReportJobs(params?: {
  page?: number
  page_size?: number
  report_type?: string
  status?: string
  search?: string
}): Promise<Paginated<ReportJobRecord>> {
  const { data } = await api.get<Paginated<ReportJobRecord>>('/admin/portal/reports/', { params })
  return data
}

export async function generateReportJob(payload: GenerateReportPayload): Promise<ReportJobRecord> {
  const { data } = await api.post<ReportJobRecord>('/admin/portal/reports/generate/', payload)
  return data
}

export async function downloadReportJob(reportId: string, fallbackFilename: string): Promise<string> {
  const response = await api.get<Blob>(`/admin/portal/reports/${reportId}/download/`, {
    responseType: 'blob',
  })
  const disposition = String(response.headers?.['content-disposition'] ?? '')
  const match = disposition.match(/filename="?([^"]+)"?/i)
  const filename = match?.[1] || fallbackFilename

  const blobUrl = URL.createObjectURL(response.data)
  try {
    const link = document.createElement('a')
    link.href = blobUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
  }
  return filename
}
