export interface QuadrantSectionMeta {
  name?: string
  target_drivers?: number
  label?: string
  sublabel?: string
  target_quota?: number
}

export interface QuadrantZoneInput {
  city_name: string
  polygon_coordinates?: number[][]
  directional_sections?: Partial<Record<'north' | 'east' | 'south' | 'west', QuadrantSectionMeta>>
}

export interface CityOption {
  id: string
  name: string
  state: string
  center: [number, number]
  zoom: number
  bounds?: [[number, number], [number, number]]
  description: string
}

export const SUPPORTED_CITIES: CityOption[] = [
  {
    id: 'Nashik',
    name: 'Nashik',
    state: 'Maharashtra',
    center: [19.9975, 73.7898],
    zoom: 13,
    bounds: [
      [19.8900, 73.6600],
      [20.0900, 73.8900],
    ],
    description: 'Carryoo Primary Logistics Operations District',
  },
  {
    id: 'Pune',
    name: 'Pune',
    state: 'Maharashtra',
    center: [18.5204, 73.8567],
    zoom: 12,
    bounds: [
      [18.4200, 73.7100],
      [18.6600, 73.9800],
    ],
    description: 'Industrial & IT Corridor (Hinjawadi, Magarpatta, MIDC)',
  },
  {
    id: 'Pimpri-Chinchwad',
    name: 'Pimpri-Chinchwad',
    state: 'Maharashtra',
    center: [18.6298, 73.7997],
    zoom: 12,
    bounds: [
      [18.5500, 73.7100],
      [18.7100, 73.8900],
    ],
    description: 'PCMC Automotive, Bhosari & Chakan Industrial Belt',
  },
  {
    id: 'Mumbai',
    name: 'Mumbai',
    state: 'Maharashtra',
    center: [19.0760, 72.8777],
    zoom: 11,
    bounds: [
      [18.9000, 72.7800],
      [19.2800, 73.0500],
    ],
    description: 'Metropolitan MMR Logistics & Port Corridor',
  },
  {
    id: 'Chhatrapati Sambhaji Nagar',
    name: 'Chhatrapati Sambhaji Nagar',
    state: 'Maharashtra',
    center: [19.8762, 75.3433],
    zoom: 13,
    bounds: [
      [19.8100, 75.2500],
      [19.9500, 75.4400],
    ],
    description: 'Marathwada Manufacturing Hub (Waluj & Shendra MIDC)',
  },
  {
    id: 'Nagpur',
    name: 'Nagpur',
    state: 'Maharashtra',
    center: [21.1458, 79.0882],
    zoom: 12,
    bounds: [
      [21.0500, 79.0000],
      [21.2500, 79.1800],
    ],
    description: 'Central India Logistics & Multi-modal Cargo Hub',
  },
]

export interface ZonalDriver {
  id: string
  name: string
  phone: string
  city: string
  lat: number
  lng: number
  status: 'Online' | 'Busy' | 'Offline'
  vehicleType: string
  vehicleNumber: string
  speedKmph: number | null
  isAvailable: boolean
  currentTripId?: string | null
  updatedAt?: string | null
}

// Point in polygon Ray-Casting algorithm for [lat, lng]
export function isPointInPolygon(point: [number, number], polygon: number[][]): boolean {
  if (!polygon || polygon.length < 3) return false
  const [lat, lng] = point
  let inside = false
  const n = polygon.length

  let j = n - 1
  for (let i = 0; i < n; i++) {
    const p1 = polygon[i]
    const p2 = polygon[j]
    const p1_lat = p1[0]
    const p1_lng = p1[1]
    const p2_lat = p2[0]
    const p2_lng = p2[1]

    if (p1_lng > lng !== p2_lng > lng && lat < ((p2_lat - p1_lat) * (lng - p1_lng)) / (p2_lng - p1_lng) + p1_lat) {
      inside = !inside
    }
    j = i
  }

  return inside
}

// Compute center point of polygon
export function calculatePolygonCenter(coords: number[][]): [number, number] {
  if (!coords || coords.length === 0) return [19.9975, 73.7898]
  const lats = coords.map((c) => c[0])
  const lngs = coords.map((c) => c[1])
  const cLat = (Math.min(...lats) + Math.max(...lats)) / 2
  const cLng = (Math.min(...lngs) + Math.max(...lngs)) / 2
  return [Number(cLat.toFixed(5)), Number(cLng.toFixed(5))]
}

export interface DirectionalQuadrant {
  key: 'north' | 'east' | 'south' | 'west'
  label: string
  sublabel: string
  polygonPoints: [number, number][]
  targetQuota: number | null
  driverCount: number
  availableCount: number
  busyCount: number
  availabilityRatio: number
  color: string
  status: 'optimal' | 'moderate' | 'critical'
}

export function interpolateAvailabilityColor(ratio: number): string {
  const r = Math.max(0, Math.min(1, ratio))
  if (r <= 0.5) {
    const t = r / 0.5
    const red = Math.round(239 + t * (245 - 239))
    const green = Math.round(68 + t * (158 - 68))
    const blue = Math.round(68 + t * (11 - 68))
    return `rgb(${red}, ${green}, ${blue})`
  } else {
    const t = (r - 0.5) / 0.5
    const red = Math.round(245 + t * (16 - 245))
    const green = Math.round(158 + t * (185 - 158))
    const blue = Math.round(11 + t * (129 - 11))
    return `rgb(${red}, ${green}, ${blue})`
  }
}

export function computeDirectionalQuadrants(
  zone: QuadrantZoneInput,
  center: [number, number],
  drivers: ZonalDriver[],
): Record<'north' | 'east' | 'south' | 'west', DirectionalQuadrant> {
  const coords: number[][] = zone.polygon_coordinates ?? []
  const lats = coords.map((c: number[]) => c[0])
  const lngs = coords.map((c: number[]) => c[1])
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const [cLat, cLng] = center
  const cityLower = zone.city_name.trim().toLowerCase()
  const cityDrivers = drivers.filter((d) => d.city.trim().toLowerCase() === cityLower)
  const sections = zone.directional_sections

  const quadrantPolygons: Record<'north' | 'east' | 'south' | 'west', {
    label: string
    sublabel: string
    points: [number, number][]
    targetQuota: number | null
  }> = {
    north: {
      label: sections?.north?.label?.trim() || 'North Section',
      sublabel: sections?.north?.sublabel?.trim() || sections?.north?.name?.trim() || `${zone.city_name} North`,
      targetQuota: typeof sections?.north?.target_drivers === 'number'
        ? sections.north.target_drivers
        : typeof sections?.north?.target_quota === 'number'
          ? sections.north.target_quota
          : null,
      points: [
        [cLat, cLng],
        [maxLat, minLng],
        [maxLat, maxLng],
        [cLat, cLng],
      ],
    },
    east: {
      label: sections?.east?.label?.trim() || 'East Section',
      sublabel: sections?.east?.sublabel?.trim() || sections?.east?.name?.trim() || `${zone.city_name} East`,
      targetQuota: typeof sections?.east?.target_drivers === 'number'
        ? sections.east.target_drivers
        : typeof sections?.east?.target_quota === 'number'
          ? sections.east.target_quota
          : null,
      points: [
        [cLat, cLng],
        [maxLat, maxLng],
        [minLat, maxLng],
        [cLat, cLng],
      ],
    },
    south: {
      label: sections?.south?.label?.trim() || 'South Section',
      sublabel: sections?.south?.sublabel?.trim() || sections?.south?.name?.trim() || `${zone.city_name} South`,
      targetQuota: typeof sections?.south?.target_drivers === 'number'
        ? sections.south.target_drivers
        : typeof sections?.south?.target_quota === 'number'
          ? sections.south.target_quota
          : null,
      points: [
        [cLat, cLng],
        [minLat, maxLng],
        [minLat, minLng],
        [cLat, cLng],
      ],
    },
    west: {
      label: sections?.west?.label?.trim() || 'West Section',
      sublabel: sections?.west?.sublabel?.trim() || sections?.west?.name?.trim() || `${zone.city_name} West`,
      targetQuota: typeof sections?.west?.target_drivers === 'number'
        ? sections.west.target_drivers
        : typeof sections?.west?.target_quota === 'number'
          ? sections.west.target_quota
          : null,
      points: [
        [cLat, cLng],
        [minLat, minLng],
        [maxLat, minLng],
        [cLat, cLng],
      ],
    },
  }

  const out = {} as Record<'north' | 'east' | 'south' | 'west', DirectionalQuadrant>
  const keys: ('north' | 'east' | 'south' | 'west')[] = ['north', 'east', 'south', 'west']

  for (const k of keys) {
    const q = quadrantPolygons[k]
    const driversInQuadrant = cityDrivers.filter((d) => isPointInPolygon([d.lat, d.lng], q.points))
    const total = driversInQuadrant.length
    const available = driversInQuadrant.filter((d) => d.isAvailable).length
    const busy = driversInQuadrant.filter((d) => d.status === 'Busy').length
    const denominator = q.targetQuota != null ? Math.max(1, q.targetQuota) : Math.max(1, total)
    const ratio = total === 0 ? 0 : Math.min(1.0, available / denominator)
    const color = total === 0 ? '#ef4444' : interpolateAvailabilityColor(ratio)
    const status: 'optimal' | 'moderate' | 'critical' =
      total === 0 || ratio < 0.25 ? 'critical' : ratio < 0.65 ? 'moderate' : 'optimal'

    out[k] = {
      key: k,
      label: q.label,
      sublabel: q.sublabel,
      polygonPoints: q.points,
      targetQuota: q.targetQuota,
      driverCount: total,
      availableCount: available,
      busyCount: busy,
      availabilityRatio: ratio,
      color,
      status,
    }
  }

  return out
}

