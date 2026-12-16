import { api } from '../client'
import { toInputDate, type DateRange } from '@/lib/dateRange'

export type AnalyticsDatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'last_month'
  | 'custom'

export type AnalyticsGranularity = 'daily' | 'weekly' | 'monthly'

export type AnalyticsQueryParams = {
  date_preset?: AnalyticsDatePreset
  start_date?: string
  end_date?: string
  granularity?: AnalyticsGranularity
  city?: string
  vehicle_category_id?: string
}

export function dateRangeToAnalyticsParams(range: DateRange): AnalyticsQueryParams {
  if (range.preset === 'today') return { date_preset: 'today' }
  if (range.preset === 'weekly') return { date_preset: 'last_7_days' }
  if (range.preset === 'monthly') return { date_preset: 'last_30_days' }
  return {
    date_preset: 'custom',
    start_date: toInputDate(range.from),
    end_date: toInputDate(range.to),
  }
}

export type DashboardOverviewResponse = {
  meta: {
    date_preset: AnalyticsDatePreset
    start_date: string
    end_date: string
    comparison_period: { start_date: string; end_date: string }
    granularity: AnalyticsGranularity
    timezone: string
    city: string
    vehicle_category_id: string
    refreshed_at: string
    financials_authorized: boolean
    activity_window_minutes: number
    authorized_cities?: string[] | null
  }
  bookings: {
    lifetime_total: number
    today_bookings: number
    lifetime_ongoing: number
    lifetime_searching: number
    period_total: number
    completed: number
    ongoing: number
    searching: number
    cancelled: number
    failed: number
    completion_rate_pct: number | null
    cancellation_rate_pct: number | null
    growth_pct: number | null
    completed_growth_pct: number | null
  }
  customers: {
    total_registered: number
    new_in_period: number
    active_in_period: number
    returning_in_period: number
    with_completed_bookings: number
    growth_pct: number | null
  }
  drivers: {
    total_registered: number
    approved: number
    pending_verification: number
    online: number
    offline: number
    busy: number
    recently_active: number
    blocked: number
  }
  fleet: {
    total_owners: number
    active_owners: number
    registered_vehicles: number
    active_vehicles: number
    maintenance_vehicles: number
    assigned_vehicles: number
    unassigned_vehicles: number
    vehicle_types_active: number
    category_distribution: Array<{
      vehicle_category_id: string
      name: string
      total_trips: number
      completed_trips: number
      growth_pct: number | null
    }>
  }
  financials: {
    gross_completed_booking_value: string
    confirmed_customer_payments: string
    confirmed_cash_collections: string
    pending_payments: string
    processed_refunds: string
    net_collections: string
    platform_commission: string
    driver_earnings: string
    toll_charges: string
    wallet_topups: string
    pending_payouts: string
    approved_payouts: string
    processed_payouts: string
    avg_completed_trip_value: string | null
    gross_revenue_growth_pct: number | null
  } | null
  recent_bookings: Array<{
    id: string
    ref: string
    state: string
    customer_name: string
    vehicle_category: string
    city: string
    created_at: string | null
    fare?: string
  }>
}

export type AnalyticsFullResponse = {
  meta: {
    date_preset: AnalyticsDatePreset
    start_date: string
    end_date: string
    comparison_period: { start_date: string; end_date: string }
    granularity: AnalyticsGranularity
    timezone: string
    city: string
    vehicle_category_id: string
    refreshed_at: string
    financials_authorized: boolean
    authorized_cities?: string[] | null
  }
  trends: Array<{
    bucket: string
    total_bookings: number
    completed_bookings: number
    cancelled_bookings: number
    gross_booking_value?: string
    confirmed_collections?: string
    refunds?: string
    driver_earnings?: string
    platform_commission?: string
  }>
  booking_breakdown: {
    status: Array<{ state: string; count: number }>
    trip_type: Array<{ trip_type: string; count: number }>
    payment_mode: Array<{ payment_mode: string; count: number }>
    peak_hours: Array<{ hour: number; label: string; bookings: number }>
    heatmap_grid: Array<{ day: string; hour: number; bookings: number }>
  }
  driver_analytics: {
    top_drivers: Array<{
      driver_id: string
      name: string
      completed_trips: number
      driver_cancellations: number
      rating_avg: number
      rating_count: number
      earnings?: string
    }>
    vehicle_category_performance: Array<{
      vehicle_category_id: string
      name: string
      total_trips: number
      completed_trips: number
      cancelled_trips: number
      gross_booking_value?: string
    }>
  }
  customer_analytics: {
    registrations_trend: Array<{ date: string; registrations: number }>
  }
  geographical_analytics: {
    service_zones: Array<{
      service_zone_id: string | null
      zone_name: string
      city: string
      total_trips: number
      completed_trips: number
    }>
  }
  cancellation_analytics: {
    reasons: Array<{ actor_state: string; reason: string; count: number }>
  }
}

export async function fetchDashboardOverview(
  params?: AnalyticsQueryParams,
): Promise<DashboardOverviewResponse> {
  const { data } = await api.get<DashboardOverviewResponse>(
    '/admin/portal/analytics/overview/',
    { params },
  )
  return data
}

export async function fetchAnalyticsFull(
  params?: AnalyticsQueryParams,
): Promise<AnalyticsFullResponse> {
  const { data } = await api.get<AnalyticsFullResponse>('/admin/portal/analytics/', {
    params,
  })
  return data
}
