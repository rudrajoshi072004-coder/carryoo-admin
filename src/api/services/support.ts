import { api } from '../client'

export type SupportTicketRecord = {
  id: string
  ticket_code: string
  subject: string
  description: string
  category: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status:
    | 'open'
    | 'in_progress'
    | 'waiting_for_requester'
    | 'resolved'
    | 'closed'
    | 'reopened'
  requester_id: string
  requester_name: string
  requester_phone: string
  requester_role: string
  assigned_to_id: string | null
  assigned_to_name: string | null
  booking_id: string | null
  booking_ref: string | null
  resolution_notes: string
  resolved_at: string | null
  last_message_at: string | null
  unread_count: number
  created_at: string | null
  updated_at: string | null
}

export type SupportMessageRecord = {
  id: string
  ticket: string
  sender: string | null
  sender_role: string
  sender_name: string
  body: string
  message_type: 'public_reply' | 'internal_note' | 'system'
  is_internal: boolean
  has_attachment: boolean
  attachment_name: string
  attachment_content_type: string
  attachment_size_bytes: number
  created_at: string
}

export type SupportActivityRecord = {
  id: string
  action: string
  previous_value: string
  new_value: string
  notes: string
  actor_label: string
  created_at: string
}

export type SupportMetaResponse = {
  categories: Array<{ value: string; label: string }>
  priorities: Array<{ value: string; label: string }>
  statuses: Array<{ value: string; label: string }>
  agents: Array<{ id: string; name: string; phone: string; role: string }>
  can_edit: boolean
}

export type SupportTicketsPageResponse = {
  count: number
  next: string | null
  previous: string | null
  results: SupportTicketRecord[]
  summary: {
    total: number
    open_count: number
    in_progress: number
    waiting: number
    resolved: number
    unassigned: number
    mine: number
  }
}

export type SupportTicketDetailResponse = {
  ticket: SupportTicketRecord
  messages: SupportMessageRecord[]
  activities: SupportActivityRecord[]
}

export async function fetchSupportMeta(): Promise<SupportMetaResponse> {
  const { data } = await api.get<SupportMetaResponse>('/admin/portal/support/meta/')
  return data
}

export async function listSupportTickets(params?: {
  page?: number
  page_size?: number
  queue?: 'all' | 'mine' | 'unassigned'
  status?: string
  priority?: string
  category?: string
  assigned_to?: string
  date_preset?: string
  search?: string
}): Promise<SupportTicketsPageResponse> {
  const { data } = await api.get<SupportTicketsPageResponse>('/admin/portal/support/tickets/', {
    params,
  })
  return data
}

export async function fetchSupportTicketDetail(
  ticketId: string,
): Promise<SupportTicketDetailResponse> {
  const { data } = await api.get<SupportTicketDetailResponse>(
    `/admin/portal/support/tickets/${ticketId}/`,
  )
  return data
}

export async function replySupportTicket(
  ticketId: string,
  payload: { body: string; is_internal?: boolean },
  idempotencyKey?: string,
): Promise<{ message: SupportMessageRecord; ticket: SupportTicketRecord }> {
  const { data } = await api.post<{ message: SupportMessageRecord; ticket: SupportTicketRecord }>(
    `/admin/portal/support/tickets/${ticketId}/reply/`,
    payload,
    idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined,
  )
  return data
}

export async function assignSupportTicket(
  ticketId: string,
  assignedTo: string | null,
): Promise<SupportTicketRecord> {
  const { data } = await api.post<SupportTicketRecord>(
    `/admin/portal/support/tickets/${ticketId}/assign/`,
    { assigned_to: assignedTo },
  )
  return data
}

export async function updateSupportTicketPriority(
  ticketId: string,
  priority: string,
): Promise<SupportTicketRecord> {
  const { data } = await api.post<SupportTicketRecord>(
    `/admin/portal/support/tickets/${ticketId}/priority/`,
    { priority },
  )
  return data
}

export async function transitionSupportTicketStatus(
  ticketId: string,
  status: string,
  resolutionNotes = '',
): Promise<SupportTicketRecord> {
  const { data } = await api.post<SupportTicketRecord>(
    `/admin/portal/support/tickets/${ticketId}/status/`,
    { status, resolution_notes: resolutionNotes },
  )
  return data
}

export async function markSupportTicketRead(ticketId: string): Promise<void> {
  await api.post(`/admin/portal/support/tickets/${ticketId}/read/`)
}
