import { api, unwrapList } from '../client'
import { cachedQuery, invalidateCache } from '../../lib/queryCache'
import type { VehicleCategory, VehicleCategoryInput } from '../types'

const VEHICLE_CATEGORIES_CACHE_KEY = 'GET:/vehicle-categories'
const VEHICLE_CATEGORIES_TTL_MS = 300_000

export async function listVehicleCategories(): Promise<VehicleCategory[]> {
  return cachedQuery(VEHICLE_CATEGORIES_CACHE_KEY, async () => {
    const { data } = await api.get('/vehicle-categories/')
    return unwrapList<VehicleCategory>(data)
  }, VEHICLE_CATEGORIES_TTL_MS)
}

export async function getVehicleCategory(id: string): Promise<VehicleCategory> {
  const { data } = await api.get<VehicleCategory>(`/vehicle-categories/${id}/`)
  return data
}

export async function createVehicleCategory(input: VehicleCategoryInput): Promise<VehicleCategory> {
  const { data } = await api.post<VehicleCategory>('/vehicle-categories/', input)
  invalidateCache(VEHICLE_CATEGORIES_CACHE_KEY)
  return data
}

export async function updateVehicleCategory(
  id: string,
  input: Partial<VehicleCategoryInput>,
): Promise<VehicleCategory> {
  const { data } = await api.patch<VehicleCategory>(`/vehicle-categories/${id}/`, input)
  invalidateCache(VEHICLE_CATEGORIES_CACHE_KEY)
  return data
}

export async function deleteVehicleCategory(id: string): Promise<void> {
  await api.delete(`/vehicle-categories/${id}/`)
  invalidateCache(VEHICLE_CATEGORIES_CACHE_KEY)
}
