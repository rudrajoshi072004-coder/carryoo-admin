import assert from 'node:assert/strict'
import test from 'node:test'

import { scrubAdminTelemetry } from '../src/lib/monitoring.ts'

test('admin telemetry scrub removes bearer tokens and bank fields', () => {
  const cleaned = scrubAdminTelemetry({
    headers: { Authorization: 'Bearer secret-token' },
    extra: { bank_account_number: '9988776655' },
  }) as Record<string, unknown>
  assert.equal((cleaned.headers as Record<string, string>).Authorization, '[redacted]')
  assert.equal((cleaned.extra as Record<string, string>).bank_account_number, '[redacted]')
})