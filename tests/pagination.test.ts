import assert from 'node:assert/strict'
import test from 'node:test'

import { collectPaginatedResults, parsePaginatedPage } from '../src/api/pagination.ts'

type Row = { id: string }

function isRow(value: unknown): value is Row {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'id' in value &&
    typeof value.id === 'string'
  )
}

test('collects every validated page and preserves the total count', async () => {
  const visited: string[] = []
  const rows = await collectPaginatedResults({
    initialUrl: 'https://api.example.test/api/v1/payments/?page=1',
    baseUrl: 'https://api.example.test/api/v1',
    isItem: isRow,
    getItemKey: (row) => row.id,
    fetchPage: async (url) => {
      visited.push(url)
      if (url.endsWith('page=1')) {
        return {
          count: 2,
          next: '?page=2',
          previous: null,
          results: [{ id: 'payment-1' }],
        }
      }
      return {
        count: 2,
        next: null,
        previous: '?page=1',
        results: [{ id: 'payment-2' }],
      }
    },
  })

  assert.deepEqual(rows, [{ id: 'payment-1' }, { id: 'payment-2' }])
  assert.equal(visited.length, 2)
})

test('rejects malformed financial rows and incomplete result sets', async () => {
  assert.throws(
    () => parsePaginatedPage({ count: 1, next: null, results: [{ id: 5 }] }, isRow, (row) => row.id),
    /invalid item/,
  )

  await assert.rejects(
    collectPaginatedResults({
      initialUrl: 'https://api.example.test/api/v1/payments/',
      baseUrl: 'https://api.example.test/api/v1',
      isItem: isRow,
      getItemKey: (row) => row.id,
      fetchPage: async () => ({
        count: 2,
        next: null,
        previous: null,
        results: [{ id: 'payment-1' }],
      }),
    }),
    /ended before all reported results/,
  )

  await assert.rejects(
    collectPaginatedResults({
      initialUrl: 'https://api.example.test/api/v1/payments/?page=1',
      baseUrl: 'https://api.example.test/api/v1',
      isItem: isRow,
      getItemKey: (row) => row.id,
      fetchPage: async (url) =>
        url.endsWith('page=1')
          ? {
              count: 2,
              next: '?page=2',
              previous: null,
              results: [{ id: 'payment-1' }],
            }
          : {
              count: 3,
              next: null,
              previous: '?page=1',
              results: [{ id: 'payment-2' }],
            },
    }),
    /total result count changed/,
  )

  await assert.rejects(
    collectPaginatedResults({
      initialUrl: 'https://api.example.test/api/v1/payments/?page=1',
      baseUrl: 'https://api.example.test/api/v1',
      isItem: isRow,
      getItemKey: (row) => row.id,
      fetchPage: async (url) => ({
        count: 2,
        next: url.endsWith('page=1') ? '?page=2' : null,
        previous: null,
        results: [{ id: 'duplicate-payment' }],
      }),
    }),
    /item more than once/,
  )
})

test('rejects pagination links outside the authorized endpoint', async () => {
  await assert.rejects(
    collectPaginatedResults({
      initialUrl: 'https://api.example.test/api/v1/payments/',
      baseUrl: 'https://api.example.test/api/v1',
      isItem: isRow,
      getItemKey: (row) => row.id,
      fetchPage: async () => ({
        count: 2,
        next: 'https://attacker.example/api/v1/payments/?page=2',
        previous: null,
        results: [{ id: 'payment-1' }],
      }),
    }),
    /outside the authorized endpoint/,
  )

  await assert.rejects(
    collectPaginatedResults({
      initialUrl: 'https://api.example.test/api/v1/payments/',
      baseUrl: 'https://api.example.test/api/v1',
      isItem: isRow,
      getItemKey: (row) => row.id,
      fetchPage: async () => ({
        count: 2,
        next: 'https://api.example.test/api/v1/wallets/?page=2',
        previous: null,
        results: [{ id: 'payment-1' }],
      }),
    }),
    /outside the authorized endpoint/,
  )
})

test('rejects repeated pagination links and propagates transport errors', async () => {
  await assert.rejects(
    collectPaginatedResults({
      initialUrl: 'https://api.example.test/api/v1/payments/',
      baseUrl: 'https://api.example.test/api/v1',
      isItem: isRow,
      getItemKey: (row) => row.id,
      fetchPage: async () => ({
        count: 2,
        next: 'https://api.example.test/api/v1/payments/',
        previous: null,
        results: [{ id: 'payment-1' }],
      }),
    }),
    /repeated pagination URL/,
  )

  await assert.rejects(
    collectPaginatedResults({
      initialUrl: 'https://api.example.test/api/v1/payments/',
      baseUrl: 'https://api.example.test/api/v1',
      isItem: isRow,
      getItemKey: (row) => row.id,
      maxPages: 1,
      fetchPage: async () => ({
        count: 2,
        next: '?page=2',
        previous: null,
        results: [{ id: 'payment-1' }],
      }),
    }),
    /Pagination limit reached/,
  )

  const transportError = new Error('API unavailable')
  await assert.rejects(
    collectPaginatedResults({
      initialUrl: 'https://api.example.test/api/v1/payments/',
      baseUrl: 'https://api.example.test/api/v1',
      isItem: isRow,
      getItemKey: (row) => row.id,
      fetchPage: async () => {
        throw transportError
      },
    }),
    (error: unknown) => error === transportError,
  )
})
