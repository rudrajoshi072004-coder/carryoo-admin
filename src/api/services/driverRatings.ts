import { api, unwrapRecord } from '../client'

export type AdminDriverRatingDriver = {
  id: string
  display_id: string
  name: string
  rating_avg: string
  rating_count: number
}

export type AdminDriverRatingItem = {
  id: string
  booking_id: string
  booking_reference: string
  booking_state: string
  booking_is_deleted: boolean
  driver: AdminDriverRatingDriver
  customer_id: string
  score: number
  tags: string[]
  comment: string
  is_flagged: boolean
  created_at: string | null
}

export type AdminDriverRatingsResponse = {
  count: number
  next: string | null
  previous: string | null
  results: AdminDriverRatingItem[]
}

export type AdminDriverRatingsFilterParams = {
  page?: number
  page_size?: number
  driver_id?: string
  booking_id?: string
  score?: number
  date_from?: string
  date_to?: string
}

export async function fetchAdminDriverRatings(
  params: AdminDriverRatingsFilterParams = {},
): Promise<AdminDriverRatingsResponse> {
  const query: Record<string, string | number> = {}
  if (params.page != null) query.page = params.page
  if (params.page_size != null) query.page_size = params.page_size
  if (params.driver_id?.trim()) query.driver_id = params.driver_id.trim()
  if (params.booking_id?.trim()) query.booking_id = params.booking_id.trim()
  if (params.score != null && params.score >= 1 && params.score <= 5) query.score = params.score
  if (params.date_from?.trim()) query.date_from = params.date_from.trim()
  if (params.date_to?.trim()) query.date_to = params.date_to.trim()

  const { data } = await api.get('/admin/portal/ratings/', { params: query })
  const payload = unwrapRecord<Partial<AdminDriverRatingsResponse>>(data)
  return {
    count: Number(payload?.count ?? 0),
    next: typeof payload?.next === 'string' ? payload.next : null,
    previous: typeof payload?.previous === 'string' ? payload.previous : null,
    results: Array.isArray(payload?.results) ? payload.results : [],
  }
}

export type AdminDriverScoreBreakdown = {
  '5': number
  '4': number
  '3': number
  '2': number
  '1': number
}

export type AdminDriverRatingsSummary = {
  rating_avg: string
  rating_count: number
  score_breakdown: AdminDriverScoreBreakdown
  rated_driver_count: number
  unrated_driver_count: number
  low_rated_driver_count: number
  low_rating_threshold: string
  filters: {
    driver_id: string | null
    date_from: string | null
    date_to: string | null
  }
}

export type AdminDriverRatingsSummaryParams = {
  driver_id?: string
  date_from?: string
  date_to?: string
}

export async function fetchAdminDriverRatingsSummary(
  params: AdminDriverRatingsSummaryParams = {},
): Promise<AdminDriverRatingsSummary> {
  const query: Record<string, string> = {}
  if (params.driver_id?.trim()) query.driver_id = params.driver_id.trim()
  if (params.date_from?.trim()) query.date_from = params.date_from.trim()
  if (params.date_to?.trim()) query.date_to = params.date_to.trim()

  const { data } = await api.get('/admin/portal/ratings/summary/', { params: query })
  const payload = unwrapRecord<Partial<AdminDriverRatingsSummary>>(data)
  const rawBreakdown = (payload?.score_breakdown ?? {}) as Record<string, unknown>
  const safeCount = (v: unknown) => {
    const n = Number(v ?? 0)
    return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0
  }

  return {
    rating_avg: String(payload?.rating_avg ?? '0.00'),
    rating_count: safeCount(payload?.rating_count),
    score_breakdown: {
      '5': safeCount(rawBreakdown['5']),
      '4': safeCount(rawBreakdown['4']),
      '3': safeCount(rawBreakdown['3']),
      '2': safeCount(rawBreakdown['2']),
      '1': safeCount(rawBreakdown['1']),
    },
    rated_driver_count: safeCount(payload?.rated_driver_count),
    unrated_driver_count: safeCount(payload?.unrated_driver_count),
    low_rated_driver_count: safeCount(payload?.low_rated_driver_count),
    low_rating_threshold: String(payload?.low_rating_threshold ?? '3.50'),
    filters: {
      driver_id: payload?.filters?.driver_id ?? null,
      date_from: payload?.filters?.date_from ?? null,
      date_to: payload?.filters?.date_to ?? null,
    },
  }
}
