import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildOverrideMaps,
  computeEffectivePermissions,
  extractAllowDenyForRole,
  formatAccountStatus,
  formatInvitationStatus,
  groupPermissionsForEditor,
} from '../src/components/admin-users/roleCatalog.ts'
import { getRoleLabel, isAdminRole } from '../src/utils/adminRoles.ts'
import type { AdminUsersMeta } from '../src/api/types.ts'

const SAMPLE_META: AdminUsersMeta = {
  roles: [
    { code: 'super_admin', label: 'Super Admin' },
    { code: 'admin', label: 'General Admin' },
    { code: 'ops_admin', label: 'Operations Admin' },
    { code: 'finance_admin', label: 'Finance Admin' },
    { code: 'support_agent', label: 'Support Executive' },
    { code: 'city_manager', label: 'City Manager' },
  ],
  permissions: [
    { code: 'dashboard.view', module: 'dashboard', action: 'view', description: 'View dashboard', is_recovery_required: false },
    { code: 'drivers.view', module: 'drivers', action: 'view', description: 'View drivers', is_recovery_required: false },
    { code: 'pricing.edit', module: 'pricing', action: 'edit', description: 'Edit pricing', is_recovery_required: false },
    { code: 'users.suspend_temp', module: 'users', action: 'suspend_temp', description: 'Temporary suspension', is_recovery_required: false },
    { code: 'users.suspend_extend', module: 'users', action: 'suspend_extend', description: 'Extend or reinstate', is_recovery_required: false },
    { code: 'admin_users.view', module: 'admin_users', action: 'view', description: 'View employees', is_recovery_required: true },
    { code: 'admin_users.manage', module: 'admin_users', action: 'manage_permissions', description: 'Manage employees', is_recovery_required: true },
    { code: 'future.audit', module: 'future_module', action: 'view', description: 'Future module', is_recovery_required: false },
  ],
    role_defaults: {
    super_admin: [
      'dashboard.view',
      'drivers.view',
      'pricing.edit',
      'users.suspend_temp',
      'users.suspend_extend',
      'admin_users.view',
      'admin_users.manage',
    ],
    ops_admin: ['dashboard.view', 'drivers.view', 'users.suspend_temp'],
    finance_admin: ['dashboard.view', 'drivers.view'],
  },
  role_ceilings: {
    super_admin: [
      'dashboard.view',
      'drivers.view',
      'pricing.edit',
      'users.suspend_temp',
      'users.suspend_extend',
      'admin_users.view',
      'admin_users.manage',
    ],
    ops_admin: ['dashboard.view', 'drivers.view', 'users.suspend_temp'],
    finance_admin: ['dashboard.view', 'drivers.view'],
  },
  recovery_permissions: ['admin_users.view', 'admin_users.manage'],
}

describe('Carryoo Admin RBAC role catalog and ceiling helpers', () => {
  it('recognizes all 6 canonical admin roles and rejects mobile or unknown roles', () => {
    for (const code of ['super_admin', 'admin', 'ops_admin', 'finance_admin', 'support_agent', 'city_manager']) {
      assert.equal(isAdminRole(code), true)
    }
    assert.equal(getRoleLabel('support_agent'), 'Support Executive')
    assert.equal(isAdminRole('customer'), false)
    assert.equal(isAdminRole('driver'), false)
    assert.equal(isAdminRole(null), false)
  })

  it('enforces role ceilings on allow overrides and supports explicit deny within role', () => {
    const overrides = buildOverrideMaps(['pricing.edit'], ['drivers.view'])
    const extracted = extractAllowDenyForRole('finance_admin', SAMPLE_META, overrides)
    assert.deepEqual(extracted.allow, [])
    assert.deepEqual(extracted.deny, ['drivers.view'])

    const effective = computeEffectivePermissions('finance_admin', SAMPLE_META, overrides)
    assert.equal(effective.has('dashboard.view'), true)
    assert.equal(effective.has('drivers.view'), false)
    assert.equal(effective.has('pricing.edit'), false)
  })

  it('protects Super Admin recovery permissions from deny overrides', () => {
    const tampered = buildOverrideMaps([], ['admin_users.manage', 'pricing.edit'])
    const extracted = extractAllowDenyForRole('super_admin', SAMPLE_META, tampered)
    assert.deepEqual(extracted.deny, ['pricing.edit'])

    const effective = computeEffectivePermissions('super_admin', SAMPLE_META, tampered)
    assert.equal(effective.has('admin_users.view'), true)
    assert.equal(effective.has('admin_users.manage'), true)
    assert.equal(effective.has('pricing.edit'), false)
  })

  it('groups known permissions into UI modules with safe fallback for unknown modules', () => {
    const groups = groupPermissionsForEditor(SAMPLE_META.permissions)
    const labels = groups.map((g) => g.label)
    assert.ok(labels.includes('Dashboard'))
    assert.ok(labels.includes('Drivers and customers'))
    assert.ok(labels.includes('Pricing'))
    assert.ok(labels.includes('Employee management'))
    assert.ok(labels.includes('Future Module'))
  })

  it('keeps account status distinct from invitation status labels', () => {
    assert.equal(formatAccountStatus('invited').label, 'Invited')
    assert.equal(formatAccountStatus('inactive').label, 'Inactive')
    assert.equal(formatInvitationStatus('pending').label, 'Pending')
    assert.equal(formatInvitationStatus('expired').label, 'Expired')
    assert.equal(formatInvitationStatus('revoked').label, 'Revoked')
  })

  it('prevents elevating ops_admin to users.suspend_extend above role ceiling', () => {
    const overrides = buildOverrideMaps(['users.suspend_extend'], [])
    const extracted = extractAllowDenyForRole('ops_admin', SAMPLE_META, overrides)
    assert.deepEqual(extracted.allow, [])
    const effective = computeEffectivePermissions('ops_admin', SAMPLE_META, overrides)
    assert.equal(effective.has('users.suspend_temp'), true)
    assert.equal(effective.has('users.suspend_extend'), false)
  })
})
