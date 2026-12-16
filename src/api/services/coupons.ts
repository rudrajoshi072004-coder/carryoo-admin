import { api } from '../client'

export type CouponDiscountType = 'flat' | 'percentage'
export type CouponFundingPolicy = 'unapproved' | 'carryoo_funded'
export type CouponVisibility = 'public' | 'private'
export type CouponCampaignStatus = 'active' | 'scheduled' | 'paused' | 'expired'
export type CouponRedemptionStatus = 'reserved' | 'redeemed' | 'released'

export interface AdminCoupon {
  id: string
  code: string
  name: string
  title: string
  description: string
  discount_type: CouponDiscountType
  discount_value: string
  max_discount_amount: string | null
  min_booking_amount: string
  valid_from: string
  valid_until: string
  max_uses: number
  used_count: number
  per_customer_limit: number
  first_booking_only: boolean
  service_cities: string[]
  vehicle_categories: string[]
  vehicle_category_names: string[]
  visibility: CouponVisibility
  funding_policy: CouponFundingPolicy
  funding_budget: string | null
  funding_reserved: string
  funding_redeemed: string
  funding_remaining: string | null
  active: boolean
  campaign_status: CouponCampaignStatus
  execution_enabled: boolean
  execution_active: boolean
  has_redemptions: boolean
  reserved_count: number
  redeemed_count: number
  released_count: number
  created_at: string
  updated_at: string
}

export interface AdminCouponInput {
  code: string
  name: string
  title: string
  description: string
  discount_type: CouponDiscountType
  discount_value: string
  max_discount_amount: string | null
  min_booking_amount: string
  valid_from: string
  valid_until: string
  max_uses: number
  per_customer_limit: number
  first_booking_only: boolean
  service_cities: string[]
  vehicle_categories: string[]
  visibility: CouponVisibility
  funding_policy: CouponFundingPolicy
  funding_budget: string | null
  active: boolean
}

export interface AdminCouponSummary {
  total_campaigns: number
  active_configured: number
  paused_count: number
  scheduled_count: number
  expired_count: number
  funded_count: number
  execution_enabled_count: number
  total_uses: number
  total_funding_budget: string
  total_funding_reserved: string
  total_funding_redeemed: string
  total_funding_remaining: string
  execution_enabled: boolean
}

export interface AdminCouponListResponse {
  success: boolean
  execution_enabled: boolean
  summary: AdminCouponSummary
  results: AdminCoupon[]
}

export interface AdminCouponRedemption {
  id: string
  coupon: string
  coupon_code: string
  booking: string
  customer: string
  customer_name: string
  customer_phone: string
  status: CouponRedemptionStatus
  original_fare: string
  discount_amount: string
  payable_amount: string
  funding_source: string
  expires_at: string | null
  created_at: string
  updated_at: string
}

export interface AdminCouponAuditRow {
  id: string
  action: string
  target_id: string
  actor_phone: string
  actor_role: string
  metadata: Record<string, unknown>
  created_at: string | null
}

export interface CouponListFilters {
  search?: string
  status?: string
  discount_type?: string
  funding_policy?: string
  visibility?: string
}

export async function listAdminCoupons(filters: CouponListFilters = {}): Promise<AdminCouponListResponse> {
  const params: Record<string, string> = {}
  if (filters.search?.trim()) params.search = filters.search.trim()
  if (filters.status && filters.status !== 'all') params.status = filters.status
  if (filters.discount_type && filters.discount_type !== 'all') params.discount_type = filters.discount_type
  if (filters.funding_policy && filters.funding_policy !== 'all') params.funding_policy = filters.funding_policy
  if (filters.visibility && filters.visibility !== 'all') params.visibility = filters.visibility
  const { data } = await api.get<AdminCouponListResponse>('/admin/portal/coupons/', { params })
  return data
}

export async function createAdminCoupon(input: AdminCouponInput): Promise<AdminCoupon> {
  const { data } = await api.post<{ success: boolean; data: AdminCoupon }>('/admin/portal/coupons/', input)
  return data.data
}

export async function updateAdminCoupon(
  id: string,
  input: Partial<AdminCouponInput>,
): Promise<AdminCoupon> {
  const { data } = await api.patch<{ success: boolean; data: AdminCoupon }>(
    `/admin/portal/coupons/${id}/`,
    input,
  )
  return data.data
}

export async function setAdminCouponStatus(
  id: string,
  active: boolean,
  reason?: string,
): Promise<AdminCoupon> {
  const { data } = await api.post<{ success: boolean; data: AdminCoupon }>(
    `/admin/portal/coupons/${id}/status/`,
    { active, reason: reason ?? '' },
  )
  return data.data
}

export async function listCouponRedemptions(
  id: string,
  statusFilter = 'all',
): Promise<{ count: number; results: AdminCouponRedemption[] }> {
  const params: Record<string, string> = {}
  if (statusFilter && statusFilter !== 'all') params.status = statusFilter
  const { data } = await api.get<{ success: boolean; count: number; results: AdminCouponRedemption[] }>(
    `/admin/portal/coupons/${id}/redemptions/`,
    { params },
  )
  return { count: data.count ?? 0, results: data.results ?? [] }
}

export async function listCouponAuditLogs(
  couponId?: string,
): Promise<{ count: number; results: AdminCouponAuditRow[] }> {
  const params: Record<string, string> = {}
  if (couponId) params.coupon_id = couponId
  const { data } = await api.get<{ success: boolean; count: number; results: AdminCouponAuditRow[] }>(
    '/admin/portal/coupons/audit/',
    { params },
  )
  return { count: data.count ?? 0, results: data.results ?? [] }
}
