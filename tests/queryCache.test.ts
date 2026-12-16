import assert from 'node:assert/strict'
import test from 'node:test'

import { cacheGet, cachedQuery, invalidateCache } from '../src/lib/queryCache.ts'

test('invalidated in-flight data cannot replace the active session cache', async () => {
  const key = 'driver-locations'
  let finishOldRequest!: (data: string) => void
  const oldRequest = cachedQuery(key, () => new Promise<string>((resolve) => {
    finishOldRequest = resolve
  }))

  invalidateCache()
  await cachedQuery(key, async () => 'current session')
  finishOldRequest('previous session')
  await oldRequest

  assert.equal(cacheGet(key), 'current session')
  invalidateCache()
})
