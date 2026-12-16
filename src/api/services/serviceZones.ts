import { api, fetchAllPages } from '../client'
import type {
  DirectionKey,
  DirectionalSectionConfig,
  ServiceZone,
  ServiceZoneInput,
  ZoneAvailabilityResponse,
} from '../types'

export async function listServiceZones(): Promise<ServiceZone[]> {
  return fetchAllPages<ServiceZone>(
    '/service-zones/',
    undefined,
    (value): value is ServiceZone => typeof value === 'object' && value !== null &&
      'id' in value && typeof value.id === 'string' &&
      'city_name' in value && typeof value.city_name === 'string' &&
      'zone_name' in value && typeof value.zone_name === 'string',
    (zone) => zone.id,
  )
}

export async function createServiceZone(input: ServiceZoneInput): Promise<ServiceZone> {
  const { data } = await api.post<ServiceZone>('/service-zones/', input)
  return data
}

export async function updateServiceZone(id: string, input: Partial<ServiceZoneInput>): Promise<ServiceZone> {
  const { data } = await api.patch<ServiceZone>(`/service-zones/${id}/`, input)
  return data
}

export async function deleteServiceZone(id: string): Promise<void> {
  await api.delete(`/service-zones/${id}/`)
}

export async function fetchZoneDriverAvailability(zoneId: string): Promise<ZoneAvailabilityResponse> {
  const { data } = await api.get<ZoneAvailabilityResponse>(`/service-zones/${zoneId}/driver-availability/`)
  return data
}

export async function fetchZoneAvailabilityOverview(
  city?: string,
): Promise<{ count: number; zones: ZoneAvailabilityResponse[] }> {
  const params = city ? { city } : {}
  const { data } = await api.get<{ count: number; zones: ZoneAvailabilityResponse[] }>(
    '/service-zones/availability-overview/',
    { params },
  )
  return data
}

export async function configureDirectionalSections(
  zoneId: string,
  sections: Record<DirectionKey, DirectionalSectionConfig>,
): Promise<{
  message: string
  directional_sections: Record<DirectionKey, DirectionalSectionConfig>
  availability: ZoneAvailabilityResponse
}> {
  const { data } = await api.post(`/service-zones/${zoneId}/configure-sections/`, {
    directional_sections: sections,
  })
  return data
}


type ZoneDriverLocation = {
  driver_id: string
  driver_name?: string
  phone?: string
  city?: string
  lat: number
  lng: number
  is_online: boolean
  vehicle_type?: string
  vehicle_number?: string
  speed_kmh?: string | number | null
  active_booking_id?: string | null
}

export function listZoneDriverLocations(): Promise<ZoneDriverLocation[]> {
  return fetchAllPages<ZoneDriverLocation>(
    '/tracking/driver-locations/',
    undefined,
    (value): value is ZoneDriverLocation => typeof value === 'object' && value !== null &&
      'driver_id' in value && typeof value.driver_id === 'string' &&
      'lat' in value && typeof value.lat === 'number' && Math.abs(value.lat) <= 90 &&
      'lng' in value && typeof value.lng === 'number' && Math.abs(value.lng) <= 180 &&
      'is_online' in value && typeof value.is_online === 'boolean',
    (location) => location.driver_id,
  )
}
