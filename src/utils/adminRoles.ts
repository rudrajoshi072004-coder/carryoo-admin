export const ADMIN_ROLES = new Set([
  'super_admin',
  'admin',
  'ops_admin',
  'finance_admin',
  'support_agent',
  'city_manager',
])

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  admin: 'General Admin',
  ops_admin: 'Operations Admin',
  finance_admin: 'Finance Admin',
  support_agent: 'Support Executive',
  city_manager: 'City Manager',
}

export function isAdminRole(role?: string | null): boolean {
  return Boolean(role && ADMIN_ROLES.has(role))
}

export function getRoleLabel(role?: string | null): string {
  if (!role) return 'Unknown'
  return ROLE_LABELS[role] ?? role
}
