import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { decideAdminSocketClose, socketNeedsOpen } from '../src/realtime/adminSessionSocketPolicy.ts'

describe('admin session socket close policy', () => {
  it('reconnects after a network close while the access token is still stored', () => {
    assert.equal(
      decideAdminSocketClose({
        stopped: false,
        generationMatches: true,
        closeCode: 1006,
        sessionRevoked: false,
        openedToken: 'current',
        storedToken: 'current',
      }),
      'reconnect',
    )
  })

  it('does not clear a login when an older socket closes after refresh', () => {
    assert.equal(
      decideAdminSocketClose({
        stopped: false,
        generationMatches: true,
        closeCode: 4401,
        sessionRevoked: true,
        openedToken: 'old',
        storedToken: 'new',
      }),
      'reconnect',
    )
  })

  it('invalidates when the stored token is still the revoked token', () => {
    assert.equal(
      decideAdminSocketClose({
        stopped: false,
        generationMatches: true,
        closeCode: 4401,
        sessionRevoked: true,
        openedToken: 'revoked',
        storedToken: 'revoked',
      }),
      'invalidate-revoked',
    )
    assert.equal(
      decideAdminSocketClose({
        stopped: false,
        generationMatches: true,
        closeCode: 4001,
        sessionRevoked: false,
        openedToken: 'expired',
        storedToken: 'expired',
      }),
      'invalidate-expired',
    )
  })

  it('ignores a close after logout so a pending timer cannot reopen', () => {
    assert.equal(
      decideAdminSocketClose({
        stopped: true,
        generationMatches: true,
        closeCode: 1006,
        sessionRevoked: false,
        openedToken: 'current',
        storedToken: 'current',
      }),
      'ignore',
    )
    assert.equal(
      decideAdminSocketClose({
        stopped: false,
        generationMatches: false,
        closeCode: 4401,
        sessionRevoked: true,
        openedToken: 'old',
        storedToken: 'old',
      }),
      'ignore',
    )
  })
})

describe('admin session socket identity', () => {
  it('keeps one open socket for the same token', () => {
    assert.equal(socketNeedsOpen({ token: 'current', readyState: 1 }, 'current', false), 'keep')
    assert.equal(socketNeedsOpen({ token: 'current', readyState: 0 }, 'current', false), 'keep')
  })

  it('opens a replacement when the access token changes', () => {
    assert.equal(socketNeedsOpen({ token: 'old', readyState: 1 }, 'new', false), 'open')
  })

  it('does not open after logout or without a token', () => {
    assert.equal(socketNeedsOpen({ token: 'current', readyState: 1 }, 'current', true), 'stop')
    assert.equal(socketNeedsOpen(null, null, false), 'stop')
  })
})
