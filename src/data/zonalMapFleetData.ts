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
  targetQuota: number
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
  coords: number[][],
  center: [number, number],
  drivers: ZonalDriver[],
): Record<'north' | 'east' | 'south' | 'west', DirectionalQuadrant> {
  const lats = coords.map((c) => c[0])
  const lngs = coords.map((c) => c[1])
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const [cLat, cLng] = center

  const quadrantPolygons: Record<'north' | 'east' | 'south' | 'west', {
    label: string
    sublabel: string
    points: [number, number][]
    targetQuota: number
  }> = {
    north: {
      label: 'North Section',
      sublabel: 'Panchavati / Dindori Naka',
      targetQuota: 8,
      points: [
        [cLat, cLng],
        [maxLat, minLng],
        [maxLat, maxLng],
        [cLat, cLng],
      ],
    },
    east: {
      label: 'East Section',
      sublabel: 'Dwarka / Mumbai-Agra Hwy',
      targetQuota: 6,
      points: [
        [cLat, cLng],
        [maxLat, maxLng],
        [minLat, maxLng],
        [cLat, cLng],
      ],
    },
    south: {
      label: 'South Section',
      sublabel: 'Nashik Road / Deolali',
      targetQuota: 8,
      points: [
        [cLat, cLng],
        [minLat, maxLng],
        [minLat, minLng],
        [cLat, cLng],
      ],
    },
    west: {
      label: 'West Section',
      sublabel: 'Satpur & Ambad MIDC',
      targetQuota: 10,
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
    const driversInQuadrant = drivers.filter((d) => isPointInPolygon([d.lat, d.lng], q.points))
    const total = driversInQuadrant.length
    const available = driversInQuadrant.filter((d) => d.isAvailable).length
    const busy = driversInQuadrant.filter((d) => d.status === 'Busy').length
    const ratio = Math.min(1.0, available / Math.max(1, q.targetQuota))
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

