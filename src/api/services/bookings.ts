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

export async function listBookings(params?: Record<string, string | number>): Promise<Booking[]> {
  const key = `GET:/bookings:${JSON.stringify(params ?? {})}`
  return cachedQuery(key, async () => {
    const { data } = await api.get('/bookings/', { params })
    return unwrapList<Booking>(data).map(normalizeBooking)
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
