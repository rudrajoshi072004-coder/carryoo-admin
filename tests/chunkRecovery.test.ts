import assert from 'node:assert/strict'
import test from 'node:test'

import {
  attemptStaleChunkRecovery,
  CHUNK_RECOVERY_STORAGE_KEY,
  CHUNK_RELOAD_COOLDOWN_MS,
  isChunkLoadError,
  type RecoveryStorageLike,
} from '../src/lib/chunkRecovery.ts'

function createMemoryStorage(): RecoveryStorageLike {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

test('isChunkLoadError identifies dynamic import and preload errors only', () => {
  assert.equal(
    isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://admin.example/assets/Drivers-abc.js')),
    true,
  )
  assert.equal(isChunkLoadError(new Error('Importing a module script failed.')), true)
  assert.equal(isChunkLoadError(new Error('Unable to preload CSS for /assets/Drivers-abc.css')), true)
  assert.equal(isChunkLoadError(Object.assign(new Error('Loading chunk 42 failed'), { name: 'ChunkLoadError' })), true)
  assert.equal(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'map')")), false)
})

test('older session recovers once on missing chunk and blocks infinite reload loops', () => {
  const storage = createMemoryStorage()
  let reloads = 0

  const first = attemptStaleChunkRecovery({
    route: '/drivers?status=pending',
    onLine: true,
    hasUnsavedWork: false,
    now: 1_000_000,
    storage,
    reload: () => {
      reloads += 1
    },
  })
  assert.deepEqual(first, { reloaded: true, reason: 'reloaded' })
  assert.equal(reloads, 1)
  const stored = JSON.parse(storage.getItem(CHUNK_RECOVERY_STORAGE_KEY) || '{}')
  assert.equal(stored.route, '/drivers?status=pending')

  // Persistent failure immediately after reload must not loop
  const second = attemptStaleChunkRecovery({
    route: '/drivers?status=pending',
    onLine: true,
    hasUnsavedWork: false,
    now: 1_005_000,
    storage,
    reload: () => {
      reloads += 1
    },
  })
  assert.deepEqual(second, { reloaded: false, reason: 'already_attempted' })
  assert.equal(reloads, 1)

  // Later deployment after cooldown can recover again
  const later = attemptStaleChunkRecovery({
    route: '/drivers',
    onLine: true,
    hasUnsavedWork: false,
    now: 1_000_000 + CHUNK_RELOAD_COOLDOWN_MS + 1,
    storage,
    reload: () => {
      reloads += 1
    },
  })
  assert.deepEqual(later, { reloaded: true, reason: 'reloaded' })
  assert.equal(reloads, 2)
})

test('recovery does not reload while offline or when unsaved work is active', () => {
  const storage = createMemoryStorage()
  let reloads = 0

  const offline = attemptStaleChunkRecovery({
    route: '/drivers',
    onLine: false,
    hasUnsavedWork: false,
    now: 2_000_000,
    storage,
    reload: () => {
      reloads += 1
    },
  })
  assert.deepEqual(offline, { reloaded: false, reason: 'offline' })
  assert.equal(reloads, 0)

  const unsaved = attemptStaleChunkRecovery({
    route: '/pricing',
    onLine: true,
    hasUnsavedWork: true,
    now: 2_000_000,
    storage,
    reload: () => {
      reloads += 1
    },
  })
  assert.deepEqual(unsaved, { reloaded: false, reason: 'unsaved_work' })
  assert.equal(reloads, 0)
})
