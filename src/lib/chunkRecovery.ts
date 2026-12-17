export const CHUNK_RECOVERY_STORAGE_KEY = 'carryoo_admin_chunk_reload_v1'
export const CHUNK_RELOAD_COOLDOWN_MS = 60_000

export type ChunkRecoveryBlockReason = 'already_attempted' | 'offline' | 'unsaved_work' | 'unsupported'

export type ChunkRecoveryResult =
  | { reloaded: true; reason: 'reloaded' }
  | { reloaded: false; reason: ChunkRecoveryBlockReason }

type RecoveryRecord = {
  route: string
  ts: number
}

export interface RecoveryStorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface RecoveryEnv {
  route: string
  onLine: boolean
  hasUnsavedWork: boolean
  now: number
  storage: RecoveryStorageLike | null
  reload: () => void
}

type DomFieldLike = {
  tagName?: string
  type?: string
  checked?: boolean
  defaultChecked?: boolean
  value?: string
  defaultValue?: string
  options?: Iterable<{ selected?: boolean; defaultSelected?: boolean }>
}

type DomDocumentLike = {
  querySelector(selector: string): unknown
  querySelectorAll(selector: string): Iterable<DomFieldLike>
}

type BrowserGlobalLike = {
  document?: DomDocumentLike
  navigator?: { onLine?: boolean }
  sessionStorage?: RecoveryStorageLike
  location?: { pathname?: string; search?: string; hash?: string; reload?: () => void }
  addEventListener?: (type: string, listener: (event: { preventDefault?: () => void }) => void) => void
}

type BlockedListener = (reason: ChunkRecoveryBlockReason) => void
const blockedListeners = new Set<BlockedListener>()

export function subscribeChunkRecoveryBlocked(listener: BlockedListener): () => void {
  blockedListeners.add(listener)
  return () => {
    blockedListeners.delete(listener)
  }
}

function notifyBlocked(reason: ChunkRecoveryBlockReason): void {
  for (const listener of blockedListeners) {
    try {
      listener(reason)
    } catch {
      /* Ignore listener errors */
    }
  }
}

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /unable to preload css/i,
  /loading chunk [\w-]+ failed/i,
  /chunkloaderror/i,
  /expected a javascript(?:-or-wasm)? module script/i,
]

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false
  const name = error instanceof Error ? error.name : ''
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : typeof (error as { message?: unknown }).message === 'string'
          ? String((error as { message: string }).message)
          : ''
  const combined = `${name} ${message}`.trim()
  if (!combined) return false
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(combined))
}

function getBrowserGlobal(): BrowserGlobalLike {
  return globalThis as unknown as BrowserGlobalLike
}

export function hasUnsavedOrActiveWork(doc: DomDocumentLike | undefined = getBrowserGlobal().document): boolean {
  if (!doc) return false
  if (doc.querySelector('[data-unsaved="true"], [role="dialog"], dialog[open]')) {
    return true
  }
  const fields = doc.querySelectorAll(
    'form input:not([type="hidden"]):not([type="search"]), form textarea, form select',
  )
  for (const field of fields) {
    const tag = String(field.tagName || '').toUpperCase()
    const type = String(field.type || '').toLowerCase()
    if (tag === 'INPUT' && (type === 'checkbox' || type === 'radio')) {
      if (field.checked !== field.defaultChecked) return true
    } else if (tag === 'SELECT' && field.options) {
      for (const opt of field.options) {
        if (opt.selected !== opt.defaultSelected) return true
      }
    } else if (field.value !== field.defaultValue) {
      return true
    }
  }
  return false
}

function defaultEnv(): RecoveryEnv | null {
  const g = getBrowserGlobal()
  if (!g.location?.reload) return null
  let storage: RecoveryStorageLike | null = null
  try {
    storage = g.sessionStorage ?? null
  } catch {
    storage = null
  }
  const reload = g.location.reload.bind(g.location)
  return {
    route: `${g.location.pathname ?? ''}${g.location.search ?? ''}${g.location.hash ?? ''}` || '/',
    onLine: g.navigator ? g.navigator.onLine !== false : true,
    hasUnsavedWork: hasUnsavedOrActiveWork(g.document),
    now: Date.now(),
    storage,
    reload,
  }
}

export function attemptStaleChunkRecovery(customEnv?: Partial<RecoveryEnv>): ChunkRecoveryResult {
  const base = defaultEnv()
  const env: RecoveryEnv | null = base
    ? { ...base, ...customEnv }
    : customEnv?.reload
      ? {
          route: customEnv.route ?? '/',
          onLine: customEnv.onLine ?? true,
          hasUnsavedWork: customEnv.hasUnsavedWork ?? false,
          now: customEnv.now ?? Date.now(),
          storage: customEnv.storage ?? null,
          reload: customEnv.reload,
        }
      : null

  if (!env) return { reloaded: false, reason: 'unsupported' }
  if (!env.onLine) return { reloaded: false, reason: 'offline' }
  if (env.hasUnsavedWork) return { reloaded: false, reason: 'unsaved_work' }

  if (env.storage) {
    try {
      const raw = env.storage.getItem(CHUNK_RECOVERY_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<RecoveryRecord>
        if (typeof parsed.ts === 'number' && env.now - parsed.ts < CHUNK_RELOAD_COOLDOWN_MS) {
          return { reloaded: false, reason: 'already_attempted' }
        }
      }
      env.storage.setItem(
        CHUNK_RECOVERY_STORAGE_KEY,
        JSON.stringify({ route: env.route, ts: env.now } satisfies RecoveryRecord),
      )
    } catch {
      return { reloaded: false, reason: 'unsupported' }
    }
  }

  env.reload()
  return { reloaded: true, reason: 'reloaded' }
}

let preloadInstalled = false

export function installVitePreloadRecovery(): void {
  const g = getBrowserGlobal()
  if (preloadInstalled || !g.addEventListener) return
  preloadInstalled = true

  g.addEventListener('vite:preloadError', (event) => {
    const result = attemptStaleChunkRecovery()
    event.preventDefault?.()
    if (!result.reloaded) {
      notifyBlocked(result.reason)
    }
  })
}
