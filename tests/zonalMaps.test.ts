import assert from 'node:assert/strict'
import test from 'node:test'

import {
  computeDirectionalQuadrants,
  SUPPORTED_CITIES,
  type ZonalDriver,
} from '../src/data/zonalMapFleetData.ts'

test('SUPPORTED_CITIES includes Pimpri-Chinchwad and Pune', () => {
  assert.ok(SUPPORTED_CITIES.some((c) => c.name === 'Pune'))
  assert.ok(SUPPORTED_CITIES.some((c) => c.name === 'Pimpri-Chinchwad'))
  assert.ok(SUPPORTED_CITIES.some((c) => c.name === 'Nashik'))
})

test('computeDirectionalQuadrants uses selected city labels and filters out other cities', () => {
  const pcmcZone = {
    city_name: 'Pimpri-Chinchwad',
    polygon_coordinates: [
      [18.60, 73.76],
      [18.66, 73.76],
      [18.66, 73.84],
      [18.60, 73.84],
      [18.60, 73.76],
    ],
  }
  const drivers: ZonalDriver[] = [
    {
      id: 'd-pcmc',
      name: 'PCMC Driver',
      phone: '+919000000001',
      city: 'Pimpri-Chinchwad',
      lat: 18.645,
      lng: 73.80,
      status: 'Online',
      vehicleType: '3W',
      vehicleNumber: 'MH14AB1234',
      speedKmph: 24,
      isAvailable: true,
      updatedAt: '2026-12-18T08:00:00Z',
    },
    {
      id: 'd-nashik',
      name: 'Nashik Driver',
      phone: '+919000000002',
      city: 'Nashik',
      lat: 18.645, // even if coords overlap, city mismatch must exclude
      lng: 73.80,
      status: 'Online',
      vehicleType: '3W',
      vehicleNumber: 'MH15CD5678',
      speedKmph: 10,
      isAvailable: true,
    },
  ]

  const quadrants = computeDirectionalQuadrants(pcmcZone, [18.63, 73.80], drivers)
  assert.equal(quadrants.north.sublabel, 'Pimpri-Chinchwad North')
  assert.equal(quadrants.south.sublabel, 'Pimpri-Chinchwad South')
  assert.equal(quadrants.east.sublabel, 'Pimpri-Chinchwad East')
  assert.equal(quadrants.west.sublabel, 'Pimpri-Chinchwad West')
  assert.equal(quadrants.north.targetQuota, null)
  assert.equal(quadrants.north.driverCount, 1)
  assert.equal(quadrants.north.availableCount, 1)
})
