import { api, fetchAllPages, unwrapList } from '../client'
import { cachedQuery } from '../../lib/queryCache'
import type { Booking } from '../types'

function normalizeBooking(booking: Booking): Booking {
  const summary = booking.driver_summary
  if (!summary) return booking
  return {
    ...booking,
    driver: booking.driver || summary.driver_id || booking.driver,
    driver_summary: {
      ...summary,
      name: summary.name || summary.driver_name,
      phone: summary.phone || summary.driver_phone,
    },
  }
}

export type BookingPageResult = {
  count: number
  next: string | null
  previous: string | null
  results: Booking[]
}

export async function listBookings(params?: Record<string, string | number>): Promise<Booking[]> {
  const key = `GET:/bookings:${JSON.stringify(params ?? {})}`
  return cachedQuery(key, async () => {
    const { data } = await api.get('/bookings/', { params })
    return unwrapList<Booking>(data).map(normalizeBooking)
  })
}

export async function listBookingsPage(params?: {
  page?: number
  page_size?: number
  state?: string
  search?: string
  ordering?: string
}): Promise<BookingPageResult> {
  const cleanParams: Record<string, string | number> = {}
  if (params?.page != null) cleanParams.page = params.page
  if (params?.page_size != null) cleanParams.page_size = params.page_size
  if (params?.state) cleanParams.state = params.state
  if (params?.search) cleanParams.search = params.search
  if (params?.ordering) cleanParams.ordering = params.ordering

  const key = `GET:/bookings/page:${JSON.stringify(cleanParams)}`
  return cachedQuery(key, async () => {
    const { data } = await api.get<unknown>('/bookings/', { params: cleanParams })
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const rec = data as Record<string, unknown>
      const inner = rec.data && typeof rec.data === 'object' && !Array.isArray(rec.data)
        ? (rec.data as Record<string, unknown>)
        : rec
      if (Array.isArray(inner.results)) {
        const results = (inner.results as Booking[]).map(normalizeBooking)
        return {
          count: typeof inner.count === 'number' ? inner.count : results.length,
          next: typeof inner.next === 'string' ? inner.next : null,
          previous: typeof inner.previous === 'string' ? inner.previous : null,
          results,
        }
      }
    }
    const list = unwrapList<Booking>(data).map(normalizeBooking)
    return { count: list.length, next: null, previous: null, results: list }
  })
}

export async function listAllBookings(): Promise<Booking[]> {
  return cachedQuery('GET:/bookings:all-pages', async () => {
    const rows = await fetchAllPages<Booking>(
      '/bookings/',
      { page_size: 200 },
      (value): value is Booking => typeof value === 'object' && value !== null &&
        'id' in value && typeof value.id === 'string' &&
        'state' in value && typeof value.state === 'string',
      (booking) => booking.id,
    )
    return rows.map(normalizeBooking)
  })
}

export async function getBooking(id: string): Promise<Booking> {
  const { data } = await api.get<Booking>(`/bookings/${id}/`)
  return normalizeBooking(data)
}
