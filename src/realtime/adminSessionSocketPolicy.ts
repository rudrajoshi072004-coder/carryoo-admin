export const ADMIN_SOCKET_REVOKED_CODE = 4401
export const ADMIN_SOCKET_REJECTED_CODE = 4001

export type AdminSocketCloseAction = 'ignore' | 'reconnect' | 'invalidate-revoked' | 'invalidate-expired'

export function decideAdminSocketClose(input: {
  stopped: boolean
  generationMatches: boolean
  closeCode: number
  sessionRevoked: boolean
  openedToken: string | null
  storedToken: string | null
}): AdminSocketCloseAction {
  if (input.stopped || !input.generationMatches) return 'ignore'
  const authFailure = input.sessionRevoked || input.closeCode === ADMIN_SOCKET_REVOKED_CODE || input.closeCode === ADMIN_SOCKET_REJECTED_CODE
  if (authFailure) {
    if (input.storedToken && input.storedToken !== input.openedToken) return 'reconnect'
    if (input.closeCode === ADMIN_SOCKET_REJECTED_CODE && !input.sessionRevoked) return 'invalidate-expired'
    return 'invalidate-revoked'
  }
  if (!input.storedToken) return 'ignore'
  return 'reconnect'
}

export function socketNeedsOpen(
  current: { token: string | null; readyState: number } | null,
  nextToken: string | null,
  stopped: boolean,
): 'stop' | 'keep' | 'open' {
  if (stopped || !nextToken) return 'stop'
  if (
    current
    && current.token === nextToken
    && (current.readyState === 0 || current.readyState === 1)
  ) {
    return 'keep'
  }
  return 'open'
}
