import type {
  AdminPermissionDefinition,
  AdminUsersMeta,
  CanonicalAdminRoleCode,
  EmployeeAccountStatus,
  EmployeeInvitationStatus,
} from '../../api/types.ts'

export type OverrideTriState = 'inherit' | 'allow' | 'deny'

export function buildOverrideMaps(
  allow: string[],
  deny: string[],
): Record<string, OverrideTriState> {
  const map: Record<string, OverrideTriState> = {}
  for (const code of allow) map[code] = 'allow'
  for (const code of deny) map[code] = 'deny'
  return map
}

export function extractAllowDenyForRole(
  role: string,
  meta: AdminUsersMeta,
  overrides: Record<string, OverrideTriState>,
): { allow: string[]; deny: string[] } {
  const ceiling = new Set(meta.role_ceilings[role] ?? [])
  const recovery = new Set(meta.recovery_permissions ?? [])
  const allow: string[] = []
  const deny: string[] = []

  for (const [code, state] of Object.entries(overrides)) {
    if (state === 'allow' && ceiling.has(code)) {
      allow.push(code)
    } else if (state === 'deny') {
      if (role === 'super_admin' && recovery.has(code)) continue
      deny.push(code)
    }
  }

  allow.sort()
  deny.sort()
  return { allow, deny }
}

export function computeEffectivePermissions(
  role: string,
  meta: AdminUsersMeta,
  overrides: Record<string, OverrideTriState>,
): Set<string> {
  const ceiling = new Set(meta.role_ceilings[role] ?? [])
  const defaults = new Set(meta.role_defaults[role] ?? [])
  const recovery = new Set(meta.recovery_permissions ?? [])
  const effective = new Set<string>()

  for (const code of defaults) {
    if (ceiling.has(code)) effective.add(code)
  }

  for (const [code, state] of Object.entries(overrides)) {
    if (state === 'deny') {
      if (role === 'super_admin' && recovery.has(code)) continue
      effective.delete(code)
    } else if (state === 'allow' && ceiling.has(code)) {
      effective.add(code)
    }
  }

  if (role === 'super_admin') {
    for (const code of recovery) {
      effective.add(code)
    }
  }
  return effective
}

export const ROLE_DESCRIPTIONS: Record<CanonicalAdminRoleCode, string> = {
  super_admin:
    'Unrestricted administrative authority across finance approvals, RBAC management, settings, and recovery.',
  admin:
    'Full day-to-day operational, customer, driver, pricing, offers, and reporting access without employee RBAC or payout approvals.',
  ops_admin:
    'Operations execution for orders, trips, live tracking, zones, drivers, KYC review, support, and campaigns without commercial pricing writes.',
  finance_admin:
    'Read-only monitoring and reconciliation across payments, wallets, payouts, GST invoices, and financial reports.',
  support_agent:
    'Customer and order support workflows, ticket resolution, and limited abuse/trip visibility without financial or system writes.',
  city_manager:
    'City-scoped operational supervision strictly for explicitly assigned active cities (global financials, payouts, and employee management denied).',
}

export type PermissionModuleGroup = {
  key: string
  label: string
  permissions: AdminPermissionDefinition[]
}

const MODULE_GROUP_MAP: Record<string, { key: string; label: string; order: number }> = {
  dashboard: { key: 'dashboard', label: 'Dashboard', order: 1 },
  orders: { key: 'orders_trips', label: 'Orders and trips', order: 2 },
  trips: { key: 'orders_trips', label: 'Orders and trips', order: 2 },
  tracking: { key: 'orders_trips', label: 'Orders and trips', order: 2 },
  zones: { key: 'orders_trips', label: 'Orders and trips', order: 2 },
  drivers: { key: 'drivers_customers', label: 'Drivers and customers', order: 3 },
  documents: { key: 'drivers_customers', label: 'Drivers and customers', order: 3 },
  customers: { key: 'drivers_customers', label: 'Drivers and customers', order: 3 },
  users: { key: 'drivers_customers', label: 'Drivers and customers', order: 3 },
  ratings: { key: 'drivers_customers', label: 'Drivers and customers', order: 3 },
  abuse: { key: 'drivers_customers', label: 'Drivers and customers', order: 3 },
  vehicles: { key: 'vehicles_fleet', label: 'Vehicles and fleet', order: 4 },
  fleet: { key: 'vehicles_fleet', label: 'Vehicles and fleet', order: 4 },
  payments: { key: 'payments_wallets', label: 'Payments and wallets', order: 5 },
  wallet: { key: 'payments_wallets', label: 'Payments and wallets', order: 5 },
  payouts: { key: 'payouts_refunds', label: 'Payouts and refunds', order: 6 },
  refunds: { key: 'payouts_refunds', label: 'Payouts and refunds', order: 6 },
  gst: { key: 'gst', label: 'GST invoices', order: 7 },
  pricing: { key: 'pricing', label: 'Pricing', order: 8 },
  offers: { key: 'offers_incentives', label: 'Offers and incentives', order: 9 },
  incentives: { key: 'offers_incentives', label: 'Offers and incentives', order: 9 },
  reports: { key: 'reports_analytics', label: 'Reports and analytics', order: 10 },
  analytics: { key: 'reports_analytics', label: 'Reports and analytics', order: 10 },
  notifications: { key: 'notifications', label: 'Notifications', order: 11 },
  support: { key: 'support', label: 'Support', order: 12 },
  settings: { key: 'settings', label: 'Settings', order: 13 },
  admin_users: { key: 'admin_users', label: 'Employee management', order: 14 },
  action_history: { key: 'system_activity', label: 'System activity', order: 15 },
  system_logs: { key: 'system_activity', label: 'System activity', order: 15 },
}

export function groupPermissionsForEditor(
  permissions: AdminPermissionDefinition[],
): PermissionModuleGroup[] {
  const buckets = new Map<string, { label: string; order: number; items: AdminPermissionDefinition[] }>()

  for (const perm of permissions) {
    const modKey = perm.module || perm.code.split('.')[0] || 'other'
    const mapped = MODULE_GROUP_MAP[modKey] ?? {
      key: modKey,
      label: modKey.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()),
      order: 99,
    }
    const bucket = buckets.get(mapped.key) ?? {
      label: mapped.label,
      order: mapped.order,
      items: [],
    }
    bucket.items.push(perm)
    buckets.set(mapped.key, bucket)
  }

  return [...buckets.entries()]
    .sort((a, b) => a[1].order - b[1].order || a[1].label.localeCompare(b[1].label))
    .map(([key, val]) => ({
      key,
      label: val.label,
      permissions: val.items,
    }))
}

export function formatDateTime(value?: string | null, fallback = 'Never'): string {
  if (!value) return fallback
  const dt = new Date(value)
  if (Number.isNaN(dt.getTime())) return fallback
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt)
}

export function formatAccountStatus(status: EmployeeAccountStatus): { label: string; tone: string } {
  switch (status) {
    case 'active':
      return { label: 'Active', tone: 'active' }
    case 'invited':
      return { label: 'Invited', tone: 'searching' }
    case 'inactive':
      return { label: 'Inactive', tone: 'inactive' }
  }
}

export function formatInvitationStatus(status: EmployeeInvitationStatus): { label: string; tone: string } {
  switch (status) {
    case 'pending':
      return { label: 'Pending', tone: 'pending' }
    case 'accepted':
      return { label: 'Accepted', tone: 'approved' }
    case 'expired':
      return { label: 'Expired', tone: 'warning' }
    case 'revoked':
      return { label: 'Revoked', tone: 'rejected' }
    case 'none':
      return { label: 'None', tone: 'off' }
  }
}

const ACTION_LABELS: Record<string, string> = {
  employee_created: 'Employee created',
  employee_invite_created: 'Invitation queued',
  employee_invite_resent: 'Invitation resent',
  employee_invite_revoked: 'Invitation revoked',
  employee_invite_accepted: 'Invitation accepted',
  employee_updated: 'Profile updated',
  employee_role_changed: 'Role changed',
  employee_permissions_changed: 'Permissions updated',
  employee_deactivated: 'Account deactivated',
  employee_reactivated: 'Account activated',
  employee_sessions_revoked: 'Sessions revoked',
  city_assignment_added: 'City assignment granted',
  city_assignment_revoked: 'City assignment revoked',
}

export function formatAuditAction(action: string): string {
  return ACTION_LABELS[action] ?? action.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}
