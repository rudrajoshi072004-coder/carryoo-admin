import { API_BASE_URL, getStoredAccessToken, invalidateClientSession, ACCESS_TOKEN_UPDATED_EVENT } from '@/api/client'
import { decideAdminSocketClose, socketNeedsOpen } from '@/realtime/adminSessionSocketPolicy'

const REVOKED_NOTICE = 'Your access was revoked. Please sign in again.'
const EXPIRED_NOTICE = 'Your session has expired. Please sign in again.'

export function adminSessionSocketUrl(token: string): string {
  const origin = API_BASE_URL.replace(/\/$/, '').replace(/\/api\/v1$/, '')
  const wsOrigin = origin.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:')
  const params = new URLSearchParams({ token, purpose: 'session' })
  return `${wsOrigin}/ws/realtime/?${params.toString()}`
}

type SocketDeps = {
  getToken: () => string | null
  invalidate: (notice: string) => void
  WebSocketImpl: typeof WebSocket
  schedule: (fn: () => void, delayMs: number) => number
  clearSchedule: (id: number) => void
  subscribeTokenUpdates: (onChange: () => void) => () => void
}

const defaultDeps: SocketDeps = {
  getToken: getStoredAccessToken,
  invalidate: invalidateClientSession,
  WebSocketImpl: WebSocket,
  schedule: (fn, delayMs) => window.setTimeout(fn, delayMs),
  clearSchedule: (id) => window.clearTimeout(id),
  subscribeTokenUpdates: (onChange) => {
    window.addEventListener(ACCESS_TOKEN_UPDATED_EVENT, onChange)
    return () => window.removeEventListener(ACCESS_TOKEN_UPDATED_EVENT, onChange)
  },
}

/**
 * Session socket for administrative revocation.
 * It does not join operational tracking groups. Close code 4401, close code 4001,
 * and a session_revoked event invalidate the login only when the stored access
 * token is still the one this socket opened with. A newer token reconnects instead.
 * Other close codes retry while a token remains stored. Logout clears the timer
 * and ignores the socket it closes.
 */
export function startAdminSessionSocket(overrides?: Partial<SocketDeps>): () => void {
  const deps = { ...defaultDeps, ...overrides }
  let stopped = false
  let socket: WebSocket | null = null
  let openedToken: string | null = null
  let generation = 0
  let timer: number | null = null
  let attempt = 0

  const clearTimer = () => {
    if (timer === null) return
    deps.clearSchedule(timer)
    timer = null
  }

  const detach = (ws: WebSocket) => {
    ws.onopen = null
    ws.onmessage = null
    ws.onclose = null
    ws.onerror = null
  }

  const failSession = (notice: string) => {
    stopped = true
    clearTimer()
    if (socket) {
      detach(socket)
      try {
        socket.close()
      } catch {
        // The socket may already be closing.
      }
      socket = null
    }
    deps.invalidate(notice)
  }

  const scheduleReconnect = () => {
    if (stopped || !deps.getToken()) return
    const delay = Math.min(15000, 1000 * 2 ** Math.min(attempt, 4))
    attempt += 1
    clearTimer()
    timer = deps.schedule(connect, delay)
  }

  const connect = () => {
    if (stopped) return
    clearTimer()
    const token = deps.getToken()
    const needs = socketNeedsOpen(
      socket ? { token: openedToken, readyState: socket.readyState } : null,
      token,
      stopped,
    )
    if (needs === 'stop') return
    if (needs === 'keep') return
    if (socket) {
      const previous = socket
      detach(previous)
      generation += 1
      try {
        previous.close()
      } catch {
        // Replacing the socket is enough.
      }
    }
    const myGeneration = generation + 1
    generation = myGeneration
    openedToken = token
    let ws: WebSocket
    try {
      ws = new deps.WebSocketImpl(adminSessionSocketUrl(token as string))
    } catch {
      scheduleReconnect()
      return
    }
    socket = ws
    ws.onopen = () => {
      if (myGeneration !== generation) return
      attempt = 0
    }
    ws.onmessage = (event) => {
      if (myGeneration !== generation || stopped) return
      let parsed: { event?: string } | null = null
      try {
        parsed = JSON.parse(String(event.data)) as { event?: string }
      } catch {
        return
      }
      if (parsed?.event === 'session_revoked') {
        applyClose(4401, true)
      }
    }
    ws.onclose = (event) => {
      if (myGeneration !== generation) return
      if (socket === ws) socket = null
      applyClose(event.code, false)
    }

    function applyClose(closeCode: number, sessionRevoked: boolean) {
      const action = decideAdminSocketClose({
        stopped,
        generationMatches: myGeneration === generation,
        closeCode,
        sessionRevoked,
        openedToken,
        storedToken: deps.getToken(),
      })
      if (action === 'ignore') return
      if (action === 'reconnect') {
        connect()
        return
      }
      failSession(action === 'invalidate-expired' ? EXPIRED_NOTICE : REVOKED_NOTICE)
    }
  }

  const unsubscribe = deps.subscribeTokenUpdates(() => {
    if (stopped) return
    const latest = deps.getToken()
    if (latest && latest !== openedToken) connect()
  })

  connect()
  return () => {
    stopped = true
    clearTimer()
    unsubscribe()
    generation += 1
    if (socket) {
      const current = socket
      detach(current)
      socket = null
      try {
        current.close()
      } catch {
        // Logout closes the socket locally. That is not a revocation.
      }
    }
  }
}
