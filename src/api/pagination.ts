export type TypeGuard<T> = (value: unknown) => value is T

type PaginatedPage<T> = {
  results: T[]
  count: number
  next: string | null
  previous: string | null
}

type CollectPagesOptions<T> = {
  initialUrl: string
  baseUrl: string
  fetchPage: (url: string) => Promise<unknown>
  isItem: TypeGuard<T>
  getItemKey: (item: T) => string
  maxPages?: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !isUnknownArray(value)
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

export function parsePaginatedPage<T>(
  payload: unknown,
  isItem: TypeGuard<T>,
  getItemKey: (item: T) => string,
): PaginatedPage<T> {
  if (isUnknownArray(payload)) {
    const results: T[] = []
    const itemKeys = new Set<string>()
    for (const item of payload) {
      if (!isItem(item)) throw new Error('The list endpoint returned an invalid item.')
      const key = getItemKey(item)
      if (key.trim().length === 0 || itemKeys.has(key)) {
        throw new Error('The list endpoint returned a missing or duplicate item key.')
      }
      itemKeys.add(key)
      results.push(item)
    }
    return { results, count: results.length, next: null, previous: null }
  }

  if (!isRecord(payload)) throw new Error('The paginated endpoint returned an invalid response.')

  const rawResults = payload.results
  const count = payload.count
  const next = payload.next
  const previous = payload.previous
  if (
    !isUnknownArray(rawResults) ||
    typeof count !== 'number' ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    (previous !== null && previous !== undefined && typeof previous !== 'string') ||
    (next !== null && typeof next !== 'string') ||
    (typeof next === 'string' && next.trim().length === 0)
  ) {
    throw new Error('The paginated endpoint returned an invalid response contract.')
  }
  if (rawResults.length > count) throw new Error('The paginated endpoint returned more rows than its count.')

  const results: T[] = []
  const itemKeys = new Set<string>()
  for (const item of rawResults) {
    if (!isItem(item)) throw new Error('The paginated endpoint returned an invalid item.')
    const key = getItemKey(item)
    if (key.trim().length === 0 || itemKeys.has(key)) {
      throw new Error('The paginated endpoint returned a missing or duplicate item key.')
    }
    itemKeys.add(key)
    results.push(item)
  }
  return { results, count, next, previous: typeof previous === 'string' ? previous : null }
}

function resolveAuthorizedUrl(rawUrl: string, base: URL, endpointPath: string): URL {
  const resolved = new URL(rawUrl, base)
  if (
    resolved.origin !== base.origin ||
    resolved.pathname !== endpointPath ||
    resolved.username.length > 0 ||
    resolved.password.length > 0 ||
    resolved.hash.length > 0
  ) {
    throw new Error('Server returned a pagination URL outside the authorized endpoint.')
  }
  return resolved
}

export async function collectPaginatedResults<T>({
  initialUrl,
  baseUrl,
  fetchPage,
  isItem,
  getItemKey,
  maxPages = 500,
}: CollectPagesOptions<T>): Promise<T[]> {
  if (!Number.isSafeInteger(maxPages) || maxPages < 1) {
    throw new Error('The pagination limit must be a positive whole number.')
  }

  const base = new URL(baseUrl)
  if (
    base.username.length > 0 ||
    base.password.length > 0 ||
    base.search.length > 0 ||
    base.hash.length > 0
  ) {
    throw new Error('API base URLs must not contain credentials, query parameters, or fragments.')
  }
  const parsedInitialUrl = new URL(initialUrl, base)
  const apiBasePath = base.pathname.replace(/\/+$/, '')
  if (
    parsedInitialUrl.origin !== base.origin ||
    !(parsedInitialUrl.pathname === apiBasePath || parsedInitialUrl.pathname.startsWith(`${apiBasePath}/`))
  ) {
    throw new Error('Initial pagination URL is outside the configured API path.')
  }
  const firstUrl = resolveAuthorizedUrl(parsedInitialUrl.href, base, parsedInitialUrl.pathname)
  const endpointPath = firstUrl.pathname
  const visited = new Set<string>()
  const visitedItemKeys = new Set<string>()
  const rows: T[] = []
  let currentUrl: URL | null = firstUrl
  let expectedCount: number | null = null
  let pageNumber = 0

  while (currentUrl) {
    if (pageNumber >= maxPages) throw new Error('Pagination limit reached before all results were loaded.')
    if (visited.has(currentUrl.href)) throw new Error('Server returned a repeated pagination URL.')
    visited.add(currentUrl.href)
    pageNumber += 1

    const page: PaginatedPage<T> = parsePaginatedPage<T>(
      await fetchPage(currentUrl.href),
      isItem,
      getItemKey,
    )
    if (expectedCount === null) expectedCount = page.count
    else if (page.count !== expectedCount) {
      throw new Error('The total result count changed while pagination was in progress.')
    }
    for (const item of page.results) {
      const key = getItemKey(item)
      if (visitedItemKeys.has(key)) throw new Error('Pagination returned an item more than once.')
      visitedItemKeys.add(key)
      rows.push(item)
    }
    currentUrl = page.next === null ? null : resolveAuthorizedUrl(page.next, currentUrl, endpointPath)
  }

  if (expectedCount !== null && rows.length !== expectedCount) {
    throw new Error('Pagination ended before all reported results were loaded.')
  }
  return rows
}

export function isUnknown(_value: unknown): _value is unknown {
  return true
}
