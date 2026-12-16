import { api, getApiErrorMessage } from '../client'

export type PlatformIntegrationRow = {
  key: string
  name: string
  status:
    | 'configured'
    | 'not_configured'
    | 'disabled'
    | 'connectivity_verified'
    | 'verification_failed'
    | 'verification_unavailable'
  detail: string
  env_managed: boolean
}

export type PlatformSettingsPayload = {
  version: number
  updated_at: string | null
  updated_by: { id: string; phone: string; name: string } | null
  company: {
    company_legal_name: string
    company_display_name: string
    company_address: string
    company_city: string
    company_state: string
    company_pincode: string
    company_support_email: string
    company_support_phone: string
    company_website: string
    company_gstin: string
    company_pan: string
    company_cin: string
  }
  branding: {
    brand_logo_key: string
    brand_logo_url: string
    brand_primary_color: string
    brand_accent_color: string
  }
  general: {
    timezone: string
    currency: string
    date_format: 'DD/MM/YYYY' | 'YYYY-MM-DD' | 'DD MMM YYYY'
    time_format: '12h' | '24h'
    default_operational_city: string
  }
  feature_controls: {
    customer_registration_enabled: boolean
    customer_booking_creation_enabled: boolean
    customer_scheduled_booking_enabled: boolean
    driver_registration_enabled: boolean
    driver_onboarding_enabled: boolean
    driver_go_online_enabled: boolean
    driver_offer_acceptance_enabled: boolean
    owner_registration_enabled: boolean
    owner_fleet_onboarding_enabled: boolean
    owner_driver_addition_enabled: boolean
    owner_vehicle_addition_enabled: boolean
  }
  financial_controls: {
    withdrawal_minimum_amount: string
    withdrawal_maximum_amount: string | null
    withdrawal_interval_hours: number
    withdrawal_fee: string
    payout_execution_enabled: boolean
  }
  maintenance: {
    maintenance_global_enabled: boolean
    maintenance_customer_enabled: boolean
    maintenance_driver_enabled: boolean
    maintenance_owner_enabled: boolean
    maintenance_title: string
    maintenance_message: string
    maintenance_scheduled_start: string | null
    maintenance_scheduled_end: string | null
    maintenance_enabled_by: { id: string; phone: string } | null
    maintenance_enabled_at: string | null
    effective_state: {
      active: boolean
      scope: string | null
      global_enabled: boolean
      scheduled_active: boolean
      apps: { customer: boolean; driver: boolean; owner: boolean }
      title: string
      message: string
      scheduled_start: string | null
      scheduled_end: string | null
    }
  }
  notifications: {
    notifications_operational_email_enabled: boolean
    notifications_push_enabled: boolean
    notifications_sms_enabled: boolean
    notifications_promotional_push_enabled: boolean
    critical_security_alerts_locked: boolean
  }
  legal_support: {
    legal_terms_url: string
    legal_privacy_url: string
    legal_cancellation_policy_url: string
    legal_refund_policy_url: string
    support_public_url: string
  }
  security: {
    jwt_auth_enforced: boolean
    token_version_revocation_enabled: boolean
    password_complexity_enforced: boolean
    city_manager_geo_isolation_enforced: boolean
    environment_managed: boolean
  }
  integrations: PlatformIntegrationRow[]
}

export type PlatformSettingsAuditRow = {
  id: string
  section: string
  version_before: number
  version_after: number
  changed_fields: string[]
  previous_values: Record<string, unknown>
  new_values: Record<string, unknown>
  reason: string
  maintenance_action: string
  actor: { id: string; phone: string; name: string; role: string } | null
  created_at: string | null
}

export async function fetchPlatformSettings(): Promise<PlatformSettingsPayload> {
  const { data } = await api.get<PlatformSettingsPayload>('/admin/portal/settings/')
  return data
}

export async function updatePlatformSettingsSection(params: {
  section: string
  updates: Record<string, unknown>
  expectedVersion: number
  reason?: string
}): Promise<PlatformSettingsPayload> {
  try {
    const { data } = await api.patch<PlatformSettingsPayload>('/admin/portal/settings/', {
      section: params.section,
      expected_version: params.expectedVersion,
      reason: params.reason || '',
      updates: params.updates,
    })
    return data
  } catch (err) {
    throw new Error(getApiErrorMessage(err))
  }
}

export async function uploadPlatformBrandingLogo(file: File): Promise<PlatformSettingsPayload> {
  const form = new FormData()
  form.append('logo', file)
  try {
    const { data } = await api.post<PlatformSettingsPayload>('/admin/portal/settings/branding/logo/', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  } catch (err) {
    throw new Error(getApiErrorMessage(err))
  }
}

export async function verifyPlatformIntegrations(): Promise<PlatformIntegrationRow[]> {
  try {
    const { data } = await api.post<{ integrations: PlatformIntegrationRow[] }>(
      '/admin/portal/settings/integrations/verify/',
      {},
    )
    return data.integrations ?? []
  } catch (err) {
    throw new Error(getApiErrorMessage(err))
  }
}

export async function fetchPlatformSettingsAudit(section = 'all'): Promise<PlatformSettingsAuditRow[]> {
  const { data } = await api.get<{ count: number; results: PlatformSettingsAuditRow[] }>(
    '/admin/portal/settings/audit/',
    { params: { section } },
  )
  return data.results ?? []
}
