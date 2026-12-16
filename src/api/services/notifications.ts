import { api } from '../client'
import type { Paginated } from '../types'

export type NotificationCategory =
  | 'general'
  | 'operational'
  | 'maintenance'
  | 'service'
  | 'offer'
  | 'account'
  | 'safety'
  | 'alert'

export type NotificationPriority = 'normal' | 'high'
export type NotificationChannel = 'in_app' | 'push'
export type AudienceType = 'all' | 'customers' | 'drivers' | 'owners' | 'roles' | 'users'

export type CampaignAudienceFilter = {
  audience_type: AudienceType
  roles: string[]
  user_ids: string[]
  city: string
  vehicle_category_id: string
  verified_drivers_only: boolean
}

export type CampaignDeliveryStats = {
  recipient_count: number
  inbox_available: number
  push_accepted: number
  push_failed: number
  skipped_no_device: number
  read_count: number
  queued_users: number
  device_attempts: {
    total: number
    accepted: number
    failed_temp: number
    failed_perm: number
    queued: number
    skipped: number
  }
}

export type FailedDeliveryRecord = {
  id: string
  recipient_phone: string
  recipient_role: string
  platform: string
  provider: string
  status: string
  attempt_count: number
  error_code: string
  error_message: string
  retry_eligible: boolean
}

export type NotificationCampaignRecord = {
  id: string
  campaign_code: string
  title: string
  message: string
  category: NotificationCategory
  priority: NotificationPriority
  status:
    | 'draft'
    | 'scheduled'
    | 'queued'
    | 'processing'
    | 'completed'
    | 'partial_failed'
    | 'failed'
    | 'cancelled'
  sender: string
  audience_filter: CampaignAudienceFilter
  channels: NotificationChannel[]
  deep_link: string
  recipient_count: number
  scheduled_at: string | null
  started_at: string | null
  completed_at: string | null
  cancelled_at: string | null
  created_at: string | null
  stats?: CampaignDeliveryStats
  failed_deliveries?: FailedDeliveryRecord[]
}

export type NotificationCampaignMeta = {
  categories: Array<{ value: NotificationCategory; label: string }>
  priorities: Array<{ value: NotificationPriority; label: string }>
  channels: NotificationChannel[]
  audience_types: AudienceType[]
  targetable_roles: string[]
  deep_links: string[]
  cities: string[]
  vehicle_categories: Array<{ id: string; name: string }>
  large_broadcast_threshold: number
  permissions: {
    can_send: boolean
    can_broadcast: boolean
    can_retry: boolean
  }
}

export type RecipientSearchUser = {
  id: string
  name: string
  phone: string
  role: string
  city: string
}

export type AudiencePreviewResult = {
  recipient_count: number
  is_bulk: boolean
  requires_confirmation: boolean
  audience_filter: CampaignAudienceFilter
}

export type CreateCampaignPayload = {
  title: string
  message: string
  category: NotificationCategory
  priority: NotificationPriority
  channels: NotificationChannel[]
  deep_link?: string
  scheduled_at?: string
  confirm_large_broadcast?: boolean
  audience_filter: Partial<CampaignAudienceFilter>
}

export async function fetchCampaignMeta(): Promise<NotificationCampaignMeta> {
  const { data } = await api.get<NotificationCampaignMeta>(
    '/admin/portal/notifications/campaigns/meta/',
  )
  return data
}

export async function searchCampaignRecipients(params?: {
  q?: string
  role?: string
  city?: string
}): Promise<RecipientSearchUser[]> {
  const { data } = await api.get<RecipientSearchUser[]>(
    '/admin/portal/notifications/campaigns/recipients-search/',
    { params },
  )
  return data
}

export async function previewCampaignAudience(payload: {
  category: NotificationCategory
  audience_filter: Partial<CampaignAudienceFilter>
}): Promise<AudiencePreviewResult> {
  const { data } = await api.post<AudiencePreviewResult>(
    '/admin/portal/notifications/campaigns/preview/',
    payload,
  )
  return data
}

export async function listNotificationCampaigns(params?: {
  page?: number
  page_size?: number
  status?: string
  category?: string
  search?: string
}): Promise<Paginated<NotificationCampaignRecord>> {
  const { data } = await api.get<Paginated<NotificationCampaignRecord>>(
    '/admin/portal/notifications/campaigns/',
    { params },
  )
  return data
}

export async function createNotificationCampaign(
  payload: CreateCampaignPayload,
  idempotencyKey?: string,
): Promise<NotificationCampaignRecord> {
  const { data } = await api.post<NotificationCampaignRecord>(
    '/admin/portal/notifications/campaigns/',
    payload,
    idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined,
  )
  return data
}

export async function fetchNotificationCampaignDetail(
  campaignId: string,
): Promise<NotificationCampaignRecord> {
  const { data } = await api.get<NotificationCampaignRecord>(
    `/admin/portal/notifications/campaigns/${campaignId}/`,
  )
  return data
}

export async function retryNotificationCampaign(
  campaignId: string,
): Promise<{ requeued: number; campaign: NotificationCampaignRecord }> {
  const { data } = await api.post<{ requeued: number; campaign: NotificationCampaignRecord }>(
    `/admin/portal/notifications/campaigns/${campaignId}/retry/`,
  )
  return data
}

export async function cancelNotificationCampaign(
  campaignId: string,
): Promise<NotificationCampaignRecord> {
  const { data } = await api.post<NotificationCampaignRecord>(
    `/admin/portal/notifications/campaigns/${campaignId}/cancel/`,
  )
  return data
}
