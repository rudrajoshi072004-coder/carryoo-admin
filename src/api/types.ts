export type ApiEnvelope<T> = {
  success: boolean
  message: string
  data: T
  errors: unknown
}

export type Paginated<T> = {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export type AuthUser = {
  id: string
  phone: string
  role: string
  name?: string
  city?: string
  assigned_cities?: string[]
  permissions?: string[]
  allowed_routes?: string[]
}

export type LoginResponse = {
  access: string
  refresh: string
  user: AuthUser
}

export type VehicleCategory = {
  id: string
  name: string
  icon?: string | null
  payload_type?: string | null
  max_weight_kg?: number | null
  max_volume_m3?: string | null
  base_fare: string
  base_fare_km?: string | null
  per_km_rate: string
  waiting_per_min?: string | null
  minimum_fare?: string | null
  outstation_base_fare?: string | null
  outstation_base_fare_km?: string | null
  outstation_per_km_rate?: string | null
  outstation_minimum_fare?: string | null
  outstation_threshold_km?: string | null
  outstation_step_km?: string | null
  outstation_step_discount?: string | null
  outstation_step_discount_percent?: string | null
  outstation_deadhead_multiplier?: string | null
  outstation_min_per_km_rate?: string | null
  commission_percent?: string | null
  helper_supported?: boolean
  intra_city_available?: boolean
  active: boolean
  priority_order?: number
  created_at?: string
  updated_at?: string
}

export type VehicleCategoryInput = {
  name: string
  base_fare: string
  base_fare_km?: string
  per_km_rate: string
  minimum_fare?: string
  waiting_per_min?: string
  outstation_base_fare?: string
  outstation_base_fare_km?: string
  outstation_per_km_rate?: string
  outstation_minimum_fare?: string
  outstation_threshold_km?: string
  outstation_step_km?: string
  outstation_step_discount?: string
  outstation_step_discount_percent?: string
  outstation_deadhead_multiplier?: string
  outstation_min_per_km_rate?: string
  commission_percent?: string
  max_weight_kg?: number
  active?: boolean
  helper_supported?: boolean
  intra_city_available?: boolean
  priority_order?: number
  icon?: string
  payload_type?: string
}

export type DriverOffer = {
  id: string
  title: string
  description?: string
  rides_count: number
  commission_rate: string
  valid_days: number
  start_date: string
  end_date: string
  banner_url: string
  vehicle_categories?: string[]
  vehicle_category_names?: string[]
  active: boolean
  priority?: number
  usages_count?: number
  drivers_benefited_count?: number
  total_commission_saved?: string
  is_active_now?: boolean
  incentive_type?: string
  reward_amount?: string
  earnings_target?: string | null
  funding_budget?: string | null
  funding_spent?: string
  paused?: boolean
  service_cities?: string[]
  created_at: string
  updated_at: string
}

export type DriverOfferInput = {
  title: string
  description?: string
  rides_count: number
  commission_rate: string
  valid_days: number
  start_date: string
  end_date: string
  banner_url: string
  vehicle_categories?: string[]
  active: boolean
  priority?: number
  incentive_type?: string
  reward_amount?: string
  earnings_target?: string
  funding_budget?: string
  service_cities?: string[]
}

export type PricingRule = {
  id: string
  name: string
  city?: string | null
  vehicle_category?: string | null
  trip_type?: 'within_city' | 'outstation' | null
  min_distance_km?: string | null
  max_distance_km?: string | null
  base_fare?: string
  per_km_rate?: string
  minimum_fare?: string | null
  surge_multiplier?: string
  active?: boolean
  created_at?: string
}

export type PricingRuleInput = {
  name: string
  city?: string
  vehicle_category?: string
  trip_type?: 'within_city' | 'outstation'
  min_distance_km?: string | null
  max_distance_km?: string | null
  base_fare?: string
  per_km_rate?: string
  minimum_fare?: string | null
  surge_multiplier?: string
  active?: boolean
}

export type BookingPaymentSummary = {
  mode: 'online_confirmed' | 'online_pending' | 'cod'
  method: string
  settlement_status:
    | 'paid'
    | 'partially_paid'
    | 'pending_payment'
    | 'cod_pending'
    | 'cod_collected'
    | 'failed'
    | 'refunded'
    | 'partially_refunded'
  paid_amount: string
  refunded_amount: string
  provider_ref?: string | null
  transaction_count: number
}

export type Booking = {
  id: string
  state: string
  booking_type: string
  pickup_address_text: string
  drop_address_text: string
  estimated_distance_km?: string
  estimated_fare?: string
  final_fare?: string
  estimated_duration_min?: number
  customer_phone?: string
  vehicle_category?: string
  trip_type?: string
  driver?: string | null
  driver_summary?: {
    name?: string
    phone?: string
    driver_id?: string
    driver_name?: string
    driver_phone?: string
    vehicle_number?: string
    vehicle_type?: string
    rating_avg?: string
  } | null
  created_at: string
  scheduled_at?: string | null
  cancellation_reason?: string
  requires_helper?: boolean
  notes?: string
  pricing_breakdown?: Record<string, string>
  has_pickup_parcel_photo?: boolean
  has_drop_parcel_photo?: boolean
  pickup_photo_url?: string
  drop_photo_url?: string
  has_toll_receipt_photo?: boolean
  toll_receipt_url?: string
  payment_summary?: BookingPaymentSummary
}

export type DirectionKey = 'north' | 'south' | 'east' | 'west'

export interface DirectionalSectionConfig {
  id: DirectionKey
  name: string
  direction: 'N' | 'S' | 'E' | 'W'
  angle_deg?: number
  active: boolean
  dispatch_radius_km?: number
  polygon_points: number[][]
  target_drivers: number
}

export interface SectionDriverSummary {
  id: string
  name: string
  phone?: string
  lat: number
  lng: number
  status: 'Online' | 'Busy' | 'Offline'
  is_available: boolean
  speed_kmph?: number
  updated_at?: string | null
}

export interface DirectionalSectionAvailability extends DirectionalSectionConfig {
  driver_count: number
  available_count: number
  busy_count: number
  availability_ratio: number
  gradient_color: string
  status_level: 'critical' | 'moderate' | 'optimal'
  drivers: SectionDriverSummary[]
}

export interface ZoneAvailabilityResponse {
  zone_id: string
  zone_name: string
  city_name: string
  active: boolean
  dispatch_radius_km: number
  service_radius_km: number
  polygon_coordinates: number[][]
  center_point: [number, number]
  sections: {
    north: DirectionalSectionAvailability
    east: DirectionalSectionAvailability
    south: DirectionalSectionAvailability
    west: DirectionalSectionAvailability
  }
  total_drivers: number
  available_drivers: number
  busy_drivers: number
  target_quota: number
  overall_availability_ratio: number
  overall_gradient_color: string
  overall_status: 'critical' | 'moderate' | 'optimal'
}

export type ServiceZone = {
  id: string
  city_name: string
  zone_name: string
  active?: boolean
  service_radius_km?: string
  dispatch_radius_km?: string
  polygon_coordinates?: number[][]
  center_point?: [number, number]
  directional_sections?: Record<DirectionKey, DirectionalSectionConfig>
}

export type ServiceZoneInput = {
  city_name: string
  zone_name: string
  active?: boolean
  service_radius_km?: string
  dispatch_radius_km?: string
  polygon_points?: number[][]
  directional_sections?: Record<DirectionKey, DirectionalSectionConfig>
}

export type SupportTicket = {
  id: string
  subject?: string
  status?: string
  priority?: string
  created_at?: string
}

export type Payout = {
  id: string
  amount?: string
  status?: string
  created_at?: string
}

export type DashboardSummary = {
  total_bookings?: number
  active_bookings?: number
  total_drivers?: number
  total_customers?: number
  revenue_today?: string
  [key: string]: unknown
}

export type CanonicalAdminRoleCode =
  | 'super_admin'
  | 'admin'
  | 'ops_admin'
  | 'finance_admin'
  | 'support_agent'
  | 'city_manager'

export type EmployeeAccountStatus = 'active' | 'invited' | 'inactive'

export type EmployeeInvitationStatus = 'pending' | 'accepted' | 'expired' | 'revoked' | 'none'

export type PermissionOverrideEffect = 'allow' | 'deny'

export type AdminPermissionDefinition = {
  code: string
  module: string
  action: string
  description: string
  is_recovery_required: boolean
}

export type AdminRoleOption = {
  code: CanonicalAdminRoleCode
  label: string
}

export type AdminUsersMeta = {
  roles: AdminRoleOption[]
  permissions: AdminPermissionDefinition[]
  role_defaults: Record<string, string[]>
  role_ceilings: Record<string, string[]>
  recovery_permissions: string[]
  service_cities?: string[]
}

export type CityAssignmentRecord = {
  id: string
  city_name: string
  status: 'active' | 'revoked'
  is_active: boolean
  assigned_by: string | null
  assigned_by_name: string | null
  assigned_at: string | null
  revoked_at: string | null
  revoked_by: string | null
  revoked_by_name: string | null
  notes: string
}

export type EmployeePermissionOverride = {
  permission_code: string
  effect: PermissionOverrideEffect
  reason: string
  updated_at: string | null
}

export type EmployeeLatestInvitation = {
  id: string
  status: EmployeeInvitationStatus
  expires_at: string
  accepted_at: string | null
  revoked_at: string | null
  created_at: string
}

export type EmployeeActivityLog = {
  id: string
  actor: string | null
  action: string
  module: string
  target_type: string
  target_id: string
  request_id?: string
  ip_address?: string | null
  metadata: Record<string, unknown>
  created_at: string
}

export type EmployeeListItem = {
  id: string
  full_name: string
  first_name: string
  last_name: string
  phone: string
  email: string
  role: CanonicalAdminRoleCode | string
  role_label: string
  city: string
  assigned_cities?: string[]
  account_status: EmployeeAccountStatus
  is_active: boolean
  is_blocked: boolean
  invitation_status: EmployeeInvitationStatus
  invited_at: string | null
  invited_by: string | null
  invitation_accepted_at: string | null
  last_login: string | null
  deactivated_at: string | null
  deactivation_reason: string
  token_version: number
  created_at: string | null
  updated_at: string | null
}

export type EmployeeDetail = EmployeeListItem & {
  effective_permissions: string[]
  role_ceiling: string[]
  permission_overrides: EmployeePermissionOverride[]
  city_assignments?: CityAssignmentRecord[]
  latest_invitation: EmployeeLatestInvitation | null
  recent_activity?: EmployeeActivityLog[]
}

export type EmployeeCreatePayload = {
  full_name: string
  phone: string
  email: string
  role: CanonicalAdminRoleCode | string
  city?: string
  assigned_cities?: string[]
  permissions?: {
    allow: string[]
    deny: string[]
  }
}

export type EmployeeInviteResponse = {
  employee: EmployeeDetail
  invitation_id: string
  invitation_expires_at: string
}

export type EmployeeRevokeInviteResponse = {
  revoked_count: number
  employee: EmployeeDetail
}
