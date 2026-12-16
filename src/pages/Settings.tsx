import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Globe,
  History,
  Lock,
  Palette,
  Plug,
  RefreshCw,
  Save,
  Scale,
  ShieldCheck,
  Sliders,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  fetchPlatformSettings,
  fetchPlatformSettingsAudit,
  updatePlatformSettingsSection,
  uploadPlatformBrandingLogo,
  verifyPlatformIntegrations,
  type PlatformIntegrationRow,
  type PlatformSettingsAuditRow,
  type PlatformSettingsPayload,
} from '@/api/services/platformSettings'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ErrorState } from '@/components/shared/EmptyState'
import { DashboardSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/context/AuthContext'
import { ADMIN_LOCALES, useAdminLanguage } from '@/i18n/LanguageContext'

function formatWhen(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function integrationBadgeTone(status: PlatformIntegrationRow['status']) {
  if (status === 'connectivity_verified') return 'completed'
  if (status === 'configured') return 'info'
  if (status === 'verification_failed') return 'failed'
  if (status === 'disabled' || status === 'verification_unavailable') return 'warning'
  return 'inactive'
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <label className="flex items-start justify-between gap-4 rounded-lg border border-border bg-muted/20 p-3 cursor-pointer">
      <div className="space-y-0.5">
        <p className="text-xs font-medium text-foreground">{label}</p>
        <p className="text-[11px] text-muted-foreground">{description}</p>
      </div>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 accent-primary"
      />
    </label>
  )
}

export default function Settings() {
  const { hasPermission } = useAuth()
  const canEdit = hasPermission('settings.edit')
  const { locale, setLocale, t } = useAdminLanguage()

  const [serverData, setServerData] = useState<PlatformSettingsPayload | null>(null)
  const [draft, setDraft] = useState<PlatformSettingsPayload | null>(null)
  const [auditRows, setAuditRows] = useState<PlatformSettingsAuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingSection, setSavingSection] = useState<string | null>(null)
  const [verifyingIntegrations, setVerifyingIntegrations] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [maintConfirmOpen, setMaintConfirmOpen] = useState(false)
  const [dirtySection, setDirtySection] = useState<string | null>(null)
  const [financialPolicyReason, setFinancialPolicyReason] = useState('')

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [settingsRes, auditRes] = await Promise.all([
        fetchPlatformSettings(),
        fetchPlatformSettingsAudit('all').catch(() => []),
      ])
      setServerData(settingsRes)
      setDraft(settingsRes)
      setAuditRows(auditRes)
      setDirtySection(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch platform settings.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  async function saveSection(section: string, updates: Record<string, unknown>, reason = '') {
    if (!draft || !canEdit || savingSection) return
    setSavingSection(section)
    try {
      const saved = await updatePlatformSettingsSection({
        section,
        updates,
        expectedVersion: draft.version,
        reason,
      })
      setServerData(saved)
      setDraft(saved)
      setDirtySection(null)
      if (section === 'financial_controls') setFinancialPolicyReason('')
      const nextAudit = await fetchPlatformSettingsAudit('all').catch(() => auditRows)
      setAuditRows(nextAudit)
      toast.success('Settings saved', {
        description: `Updated ${section.replace('_', ' ')} (v${saved.version}).`,
      })
    } catch (err) {
      toast.error('Could not save settings', {
        description: err instanceof Error ? err.message : 'Save failed.',
      })
    } finally {
      setSavingSection(null)
    }
  }

  async function handleLogoFile(file: File | undefined) {
    if (!file || !canEdit) return
    setUploadingLogo(true)
    try {
      const saved = await uploadPlatformBrandingLogo(file)
      setServerData(saved)
      setDraft(saved)
      toast.success('Branding logo uploaded')
    } catch (err) {
      toast.error('Logo upload failed', {
        description: err instanceof Error ? err.message : 'Upload failed.',
      })
    } finally {
      setUploadingLogo(false)
    }
  }

  async function handleVerifyIntegrations() {
    setVerifyingIntegrations(true)
    try {
      const next = await verifyPlatformIntegrations()
      setDraft((prev) => (prev ? { ...prev, integrations: next } : prev))
      toast.success('Integration checks completed')
    } catch (err) {
      toast.error('Verification failed', {
        description: err instanceof Error ? err.message : 'Could not check integrations.',
      })
    } finally {
      setVerifyingIntegrations(false)
    }
  }

  if (loading && !draft) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('pages.settings.title')} subtitle={t('pages.settings.subtitle')} crumbs={[{ label: t('settings') }]} />
        <DashboardSkeleton />
      </div>
    )
  }

  if (error || !draft || !serverData) {
    return (
      <ErrorState
        title={t('pages.settings.loadError')}
        description={error ?? 'Could not fetch platform settings.'}
        action={<Button onClick={() => void loadAll()}>{t('ui.retry')}</Button>}
      />
    )
  }

  const maintActive = draft.maintenance.effective_state.active

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Settings"
        subtitle="Typed, versioned, and auditable Carryoo platform controls."
        crumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Settings' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">Config v{draft.version}</Badge>
            {maintActive ? (
              <StatusBadge status={`Maintenance (${draft.maintenance.effective_state.scope ?? 'active'})`} tone="warning" />
            ) : (
              <StatusBadge status="Platform Live" tone="active" />
            )}
            <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      {dirtySection ? (
        <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs">
          <span className="font-medium text-amber-800 dark:text-amber-300">
            Unsaved changes in {dirtySection.replace('_', ' ')} section. Save or refresh to discard.
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft(serverData)
              setDirtySection(null)
            }}
          >
            Discard changes
          </Button>
        </div>
      ) : null}

      {!canEdit ? (
        <div className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          Read-only view. Only an active <strong>Super Admin</strong> can modify platform settings.
        </div>
      ) : null}

      <Tabs defaultValue="maintenance" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="financial">Withdrawal Policy</TabsTrigger>
          <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
          <TabsTrigger value="features">App Controls</TabsTrigger>
          <TabsTrigger value="company">Company</TabsTrigger>
          <TabsTrigger value="branding">Branding</TabsTrigger>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
          <TabsTrigger value="legal">Legal & Support</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="history">Change History ({auditRows.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="financial">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Scale className="h-4 w-4" />
                Driver Withdrawal Policy
              </CardTitle>
              <CardDescription>
                Super Admin-only policy. A maximum amount is required before drivers can submit withdrawal requests.
                Provider transfers remain disabled and approvals do not represent a completed transfer.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Minimum withdrawal (INR)</label>
                  <Input value={draft.financial_controls.withdrawal_minimum_amount} disabled readOnly />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Maximum withdrawal (INR)</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft.financial_controls.withdrawal_maximum_amount ?? ''}
                    disabled={!canEdit}
                    placeholder="Required to enable withdrawals"
                    onChange={(e) => {
                      setDraft({
                        ...draft,
                        financial_controls: {
                          ...draft.financial_controls,
                          withdrawal_maximum_amount: e.target.value || null,
                        },
                      })
                      setDirtySection('financial_controls')
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Minimum interval (hours)</label>
                  <Input value={draft.financial_controls.withdrawal_interval_hours} disabled readOnly />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Withdrawal fee (fixed)</label>
                  <Input value={draft.financial_controls.withdrawal_fee} disabled readOnly />
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                Payout execution: {draft.financial_controls.payout_execution_enabled ? 'enabled' : 'disabled'}.
                This control cannot be enabled from the portal.
                {draft.financial_controls.withdrawal_maximum_amount === null
                  ? ' Withdrawals are currently disabled until a maximum is configured.'
                  : ''}
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Reason for policy change</label>
                <Input
                  value={financialPolicyReason}
                  disabled={!canEdit}
                  maxLength={500}
                  onChange={(e) => setFinancialPolicyReason(e.target.value)}
                  placeholder="Required for the immutable settings audit record"
                />
              </div>
              {canEdit ? (
                <Button
                  size="sm"
                  disabled={savingSection === 'financial_controls' || financialPolicyReason.trim().length < 3}
                  onClick={() =>
                    void saveSection(
                      'financial_controls',
                      {
                        withdrawal_maximum_amount: draft.financial_controls.withdrawal_maximum_amount,
                      },
                      financialPolicyReason.trim(),
                    )
                  }
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Withdrawal Policy
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 1. Maintenance Mode */}
        <TabsContent value="maintenance">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Maintenance Mode & Scheduled Windows
              </CardTitle>
              <CardDescription>
                Global maintenance takes precedence over app-specific flags. Active deliveries, GPS tracking, payments, webhooks, wallets, and support remain operational.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <ToggleRow
                  label="Global Maintenance Mode"
                  description="Applies to Customer, Driver, and Owner apps simultaneously."
                  checked={draft.maintenance.maintenance_global_enabled}
                  disabled={!canEdit}
                  onChange={(v) => {
                    setDraft({ ...draft, maintenance: { ...draft.maintenance, maintenance_global_enabled: v } })
                    setDirtySection('maintenance')
                  }}
                />
                <ToggleRow
                  label="Customer App Maintenance"
                  description="Blocks new customer bookings & registrations."
                  checked={draft.maintenance.maintenance_customer_enabled}
                  disabled={!canEdit}
                  onChange={(v) => {
                    setDraft({ ...draft, maintenance: { ...draft.maintenance, maintenance_customer_enabled: v } })
                    setDirtySection('maintenance')
                  }}
                />
                <ToggleRow
                  label="Driver App Maintenance"
                  description="Blocks drivers going online, dispatch matching, and new offer acceptance."
                  checked={draft.maintenance.maintenance_driver_enabled}
                  disabled={!canEdit}
                  onChange={(v) => {
                    setDraft({ ...draft, maintenance: { ...draft.maintenance, maintenance_driver_enabled: v } })
                    setDirtySection('maintenance')
                  }}
                />
                <ToggleRow
                  label="Owner App Maintenance"
                  description="Blocks fleet onboarding, driver additions, and vehicle additions/assignments."
                  checked={draft.maintenance.maintenance_owner_enabled}
                  disabled={!canEdit}
                  onChange={(v) => {
                    setDraft({ ...draft, maintenance: { ...draft.maintenance, maintenance_owner_enabled: v } })
                    setDirtySection('maintenance')
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Maintenance Title</label>
                  <Input
                    value={draft.maintenance.maintenance_title}
                    disabled={!canEdit}
                    onChange={(e) => {
                      setDraft({ ...draft, maintenance: { ...draft.maintenance, maintenance_title: e.target.value } })
                      setDirtySection('maintenance')
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Scheduled Start (optional)</label>
                    <Input
                      type="datetime-local"
                      value={toLocalDateTimeInput(draft.maintenance.maintenance_scheduled_start)}
                      disabled={!canEdit}
                      onChange={(e) => {
                        setDraft({
                          ...draft,
                          maintenance: {
                            ...draft.maintenance,
                            maintenance_scheduled_start: e.target.value ? new Date(e.target.value).toISOString() : null,
                          },
                        })
                        setDirtySection('maintenance')
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Scheduled End (optional)</label>
                    <Input
                      type="datetime-local"
                      value={toLocalDateTimeInput(draft.maintenance.maintenance_scheduled_end)}
                      disabled={!canEdit}
                      onChange={(e) => {
                        setDraft({
                          ...draft,
                          maintenance: {
                            ...draft.maintenance,
                            maintenance_scheduled_end: e.target.value ? new Date(e.target.value).toISOString() : null,
                          },
                        })
                        setDirtySection('maintenance')
                      }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-1">Public Maintenance Message</label>
                <textarea
                  rows={2}
                  value={draft.maintenance.maintenance_message}
                  disabled={!canEdit}
                  onChange={(e) => {
                    setDraft({ ...draft, maintenance: { ...draft.maintenance, maintenance_message: e.target.value } })
                    setDirtySection('maintenance')
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>

              {canEdit ? (
                <Button
                  size="sm"
                  disabled={savingSection === 'maintenance'}
                  onClick={() => setMaintConfirmOpen(true)}
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Maintenance Settings
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. Application Feature Controls */}
        <TabsContent value="features">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sliders className="h-4 w-4" />
                Application Feature Controls
              </CardTitle>
              <CardDescription>
                Every toggle below is enforced server-side across mobile and dispatch endpoints without overriding KYC, suspensions, or permanent blocks.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Customer App</h4>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  <ToggleRow
                    label="Customer Registrations"
                    description="Allow new customer signups via OTP/Firebase."
                    checked={draft.feature_controls.customer_registration_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, customer_registration_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                  <ToggleRow
                    label="Booking Creation"
                    description="Allow customers to create new bookings."
                    checked={draft.feature_controls.customer_booking_creation_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, customer_booking_creation_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                  <ToggleRow
                    label="Scheduled Bookings"
                    description="Allow scheduled future-pickup bookings."
                    checked={draft.feature_controls.customer_scheduled_booking_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, customer_scheduled_booking_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Driver App</h4>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  <ToggleRow
                    label="Driver Registrations"
                    description="Allow new driver signups."
                    checked={draft.feature_controls.driver_registration_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, driver_registration_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                  <ToggleRow
                    label="Driver Onboarding"
                    description="Allow drivers to submit onboarding profiles."
                    checked={draft.feature_controls.driver_onboarding_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, driver_onboarding_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                  <ToggleRow
                    label="Go Online Availability"
                    description="Allow drivers to switch online for dispatch."
                    checked={draft.feature_controls.driver_go_online_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, driver_go_online_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                  <ToggleRow
                    label="Dispatch & Offer Acceptance"
                    description="Allow dispatch matching and ride offer acceptance."
                    checked={draft.feature_controls.driver_offer_acceptance_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, driver_offer_acceptance_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Owner App</h4>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  <ToggleRow
                    label="Owner Registrations"
                    description="Allow new fleet owner signups."
                    checked={draft.feature_controls.owner_registration_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, owner_registration_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                  <ToggleRow
                    label="Fleet Onboarding Updates"
                    description="Allow fleet owners to update business onboarding details."
                    checked={draft.feature_controls.owner_fleet_onboarding_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, owner_fleet_onboarding_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                  <ToggleRow
                    label="Add Fleet Drivers"
                    description="Allow fleet owners to add drivers to their fleet."
                    checked={draft.feature_controls.owner_driver_addition_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, owner_driver_addition_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                  <ToggleRow
                    label="Add Fleet Vehicles"
                    description="Allow fleet owners to register new vehicles."
                    checked={draft.feature_controls.owner_vehicle_addition_enabled}
                    disabled={!canEdit}
                    onChange={(v) => {
                      setDraft({ ...draft, feature_controls: { ...draft.feature_controls, owner_vehicle_addition_enabled: v } })
                      setDirtySection('feature_controls')
                    }}
                  />
                </div>
              </div>

              {canEdit ? (
                <Button
                  size="sm"
                  disabled={savingSection === 'feature_controls'}
                  onClick={() => void saveSection('feature_controls', draft.feature_controls)}
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Feature Controls
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. Company Profile */}
        <TabsContent value="company">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4" />
                Company Profile
              </CardTitle>
              <CardDescription>
                GSTIN format validation checks 15-character structure & checksum only; it does not perform GSTN verification, activate GST billing, or alter historical invoice snapshots.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {([
                  ['company_legal_name', 'Legal Company Name'],
                  ['company_display_name', 'Display Name'],
                  ['company_support_email', 'Support Email'],
                  ['company_support_phone', 'Support Phone'],
                  ['company_website', 'Website URL'],
                  ['company_address', 'Registered Address'],
                  ['company_city', 'City'],
                  ['company_state', 'State'],
                  ['company_pincode', 'Pincode'],
                  ['company_gstin', 'GSTIN (Format Validated Only)'],
                  ['company_pan', 'PAN'],
                  ['company_cin', 'CIN'],
                ] as const).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-xs text-muted-foreground mb-1">{label}</label>
                    <Input
                      value={draft.company[key]}
                      disabled={!canEdit}
                      onChange={(e) => {
                        setDraft({ ...draft, company: { ...draft.company, [key]: e.target.value } })
                        setDirtySection('company')
                      }}
                    />
                  </div>
                ))}
              </div>
              {canEdit ? (
                <Button
                  size="sm"
                  disabled={savingSection === 'company'}
                  onClick={() => void saveSection('company', draft.company)}
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Company Profile
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. Branding */}
        <TabsContent value="branding">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Palette className="h-4 w-4" />
                Branding Assets & Web Colors
              </CardTitle>
              <CardDescription>
                Applies to Admin Portal & public API metadata only. Compiled mobile app icons and splash screens require native app builds.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Logo URL (HTTPS)</label>
                  <Input
                    value={draft.branding.brand_logo_url}
                    disabled={!canEdit}
                    onChange={(e) => {
                      setDraft({ ...draft, branding: { ...draft.branding, brand_logo_url: e.target.value } })
                      setDirtySection('branding')
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Primary Color (#RRGGBB)</label>
                  <Input
                    value={draft.branding.brand_primary_color}
                    disabled={!canEdit}
                    onChange={(e) => {
                      setDraft({ ...draft, branding: { ...draft.branding, brand_primary_color: e.target.value } })
                      setDirtySection('branding')
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Accent Color (#RRGGBB)</label>
                  <Input
                    value={draft.branding.brand_accent_color}
                    disabled={!canEdit}
                    onChange={(e) => {
                      setDraft({ ...draft, branding: { ...draft.branding, brand_accent_color: e.target.value } })
                      setDirtySection('branding')
                    }}
                  />
                </div>
              </div>
              {canEdit ? (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    size="sm"
                    disabled={savingSection === 'branding'}
                    onClick={() =>
                      void saveSection('branding', {
                        brand_logo_url: draft.branding.brand_logo_url,
                        brand_primary_color: draft.branding.brand_primary_color,
                        brand_accent_color: draft.branding.brand_accent_color,
                      })
                    }
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Branding
                  </Button>
                  <label className="inline-flex items-center gap-1.5 rounded-md border border-input px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-muted">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingLogo ? 'Uploading…' : 'Upload PNG/JPG/WEBP Logo (R2)'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={uploadingLogo}
                      onChange={(e) => void handleLogoFile(e.target.files?.[0])}
                    />
                  </label>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. General */}
        <TabsContent value="general">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Globe className="h-4 w-4" />
                General Settings & Display Preferences
              </CardTitle>
              <CardDescription>
                Timezone (Asia/Kolkata) and Currency (INR) are read-only deployment invariants to preserve financial & GST calculations.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Platform Timezone (Read-Only)</label>
                  <Input value={draft.general.timezone} disabled />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Currency (Read-Only)</label>
                  <Input value={draft.general.currency} disabled />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Default Operational City</label>
                  <Input
                    value={draft.general.default_operational_city}
                    disabled={!canEdit}
                    onChange={(e) => {
                      setDraft({ ...draft, general: { ...draft.general, default_operational_city: e.target.value } })
                      setDirtySection('general')
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Date Format</label>
                  <Select
                    value={draft.general.date_format}
                    disabled={!canEdit}
                    onValueChange={(v) => {
                      setDraft({
                        ...draft,
                        general: { ...draft.general, date_format: v as PlatformSettingsPayload['general']['date_format'] },
                      })
                      setDirtySection('general')
                    }}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                      <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                      <SelectItem value="DD MMM YYYY">DD MMM YYYY</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Time Format</label>
                  <Select
                    value={draft.general.time_format}
                    disabled={!canEdit}
                    onValueChange={(v) => {
                      setDraft({
                        ...draft,
                        general: { ...draft.general, time_format: v as PlatformSettingsPayload['general']['time_format'] },
                      })
                      setDirtySection('general')
                    }}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="12h">12-hour</SelectItem>
                      <SelectItem value="24h">24-hour</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Admin Portal Language (Local Preference)</label>
                  <Select value={locale} onValueChange={setLocale}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ADMIN_LOCALES.map((loc) => (
                        <SelectItem key={loc.code} value={loc.code}>{loc.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {canEdit ? (
                <Button
                  size="sm"
                  disabled={savingSection === 'general'}
                  onClick={() =>
                    void saveSection('general', {
                      date_format: draft.general.date_format,
                      time_format: draft.general.time_format,
                      default_operational_city: draft.general.default_operational_city,
                    })
                  }
                >
                  <Save className="h-3.5 w-3.5" />
                  Save General Settings
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. Notifications */}
        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Bell className="h-4 w-4" />
                System Notification Channels
              </CardTitle>
              <CardDescription>
                Critical security, emergency SOS, and legally required communications remain locked enabled.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                <ToggleRow
                  label="Operational Emails"
                  description="Booking receipts, KYC updates, and non-security operational emails."
                  checked={draft.notifications.notifications_operational_email_enabled}
                  disabled={!canEdit}
                  onChange={(v) => {
                    setDraft({
                      ...draft,
                      notifications: { ...draft.notifications, notifications_operational_email_enabled: v },
                    })
                    setDirtySection('notifications')
                  }}
                />
                <ToggleRow
                  label="Push Notification Channel"
                  description="FCM / Expo operational push notifications."
                  checked={draft.notifications.notifications_push_enabled}
                  disabled={!canEdit}
                  onChange={(v) => {
                    setDraft({
                      ...draft,
                      notifications: { ...draft.notifications, notifications_push_enabled: v },
                    })
                    setDirtySection('notifications')
                  }}
                />
                <ToggleRow
                  label="SMS Delivery Channel"
                  description="OTP and SMS fallback notifications."
                  checked={draft.notifications.notifications_sms_enabled}
                  disabled={!canEdit}
                  onChange={(v) => {
                    setDraft({
                      ...draft,
                      notifications: { ...draft.notifications, notifications_sms_enabled: v },
                    })
                    setDirtySection('notifications')
                  }}
                />
                <ToggleRow
                  label="Promotional Push Campaigns"
                  description="Marketing announcements (individual user opt-outs still apply)."
                  checked={draft.notifications.notifications_promotional_push_enabled}
                  disabled={!canEdit}
                  onChange={(v) => {
                    setDraft({
                      ...draft,
                      notifications: { ...draft.notifications, notifications_promotional_push_enabled: v },
                    })
                    setDirtySection('notifications')
                  }}
                />
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <Lock className="h-3.5 w-3.5" />
                Critical security, suspension, and emergency alerts are always enabled.
              </div>
              {canEdit ? (
                <Button
                  size="sm"
                  disabled={savingSection === 'notifications'}
                  onClick={() =>
                    void saveSection('notifications', {
                      notifications_operational_email_enabled: draft.notifications.notifications_operational_email_enabled,
                      notifications_push_enabled: draft.notifications.notifications_push_enabled,
                      notifications_sms_enabled: draft.notifications.notifications_sms_enabled,
                      notifications_promotional_push_enabled: draft.notifications.notifications_promotional_push_enabled,
                    })
                  }
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Notification Settings
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 7. Integrations (Read-only, zero secrets) */}
        <TabsContent value="integrations">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Plug className="h-4 w-4" />
                  Provider Integrations (Environment-Managed)
                </CardTitle>
                <CardDescription>
                  Credentials are managed exclusively in deployment environment variables and are never exposed or editable here.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" disabled={verifyingIntegrations} onClick={() => void handleVerifyIntegrations()}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {verifyingIntegrations ? 'Checking…' : 'Verify Connectivity'}
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {draft.integrations.map((row) => (
                <div key={row.key} className="rounded-xl border border-border bg-muted/20 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{row.name}</span>
                    <StatusBadge status={row.status.replace(/_/g, ' ')} tone={integrationBadgeTone(row.status)} />
                  </div>
                  <p className="text-[11px] text-muted-foreground">{row.detail}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 8. Legal & Support */}
        <TabsContent value="legal">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Scale className="h-4 w-4" />
                Legal Links & Public Support
              </CardTitle>
              <CardDescription>
                Only validated http:// or https:// URLs are saved. Support contact fields are configured under Company Profile.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {([
                  ['legal_terms_url', 'Terms & Conditions URL'],
                  ['legal_privacy_url', 'Privacy Policy URL'],
                  ['legal_cancellation_policy_url', 'Cancellation Policy URL'],
                  ['legal_refund_policy_url', 'Refund Policy URL'],
                  ['support_public_url', 'Public Support / Help Portal URL'],
                ] as const).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-xs text-muted-foreground mb-1">{label}</label>
                    <Input
                      value={draft.legal_support[key]}
                      disabled={!canEdit}
                      placeholder="https://carryoo.in/..."
                      onChange={(e) => {
                        setDraft({ ...draft, legal_support: { ...draft.legal_support, [key]: e.target.value } })
                        setDirtySection('legal_support')
                      }}
                    />
                  </div>
                ))}
              </div>
              {canEdit ? (
                <Button
                  size="sm"
                  disabled={savingSection === 'legal_support'}
                  onClick={() => void saveSection('legal_support', draft.legal_support)}
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Legal & Support Links
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 9. Security (Read-only) */}
        <TabsContent value="security">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4" />
                Security Policies (Deployment-Enforced)
              </CardTitle>
              <CardDescription>
                Authentication, session revocation, password strength, and geographic isolation controls are strictly enforced in code/environment and cannot be weakened at runtime.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
              {[
                ['JWT Bearer & Token Version Revocation', draft.security.token_version_revocation_enabled],
                ['Django Password Complexity Validators', draft.security.password_complexity_enforced],
                ['City Manager Geographic Isolation', draft.security.city_manager_geo_isolation_enforced],
                ['Environment-Managed Secrets & Signing Keys', draft.security.environment_managed],
              ].map(([label, enabled]) => (
                <div key={String(label)} className="flex items-center justify-between rounded-lg border border-border bg-muted/20 p-3">
                  <span className="font-medium text-foreground">{label}</span>
                  <StatusBadge status={enabled ? 'Enforced' : 'Inactive'} tone="active" />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 10. Change History */}
        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="h-4 w-4" />
                Immutable Settings Audit History
              </CardTitle>
              <CardDescription>
                Every configuration mutation records actor, version transition, changed fields, and reason atomically.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {auditRows.length === 0 ? (
                <p className="text-muted-foreground">No settings changes recorded yet.</p>
              ) : (
                auditRows.map((evt) => (
                  <div key={evt.id} className="rounded-lg border border-border bg-muted/20 p-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {evt.section.toUpperCase()} · v{evt.version_before} → v{evt.version_after}
                        {evt.maintenance_action ? ` (${evt.maintenance_action})` : ''}
                      </span>
                      <span className="text-[11px] text-muted-foreground">{formatWhen(evt.created_at)}</span>
                    </div>
                    <p className="text-muted-foreground">
                      Changed: {evt.changed_fields.join(', ')}
                      {evt.reason ? ` · Reason: ${evt.reason}` : ''}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Actor: {evt.actor ? `${evt.actor.name} (${evt.actor.role})` : 'System'}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={maintConfirmOpen}
        title={
          draft.maintenance.maintenance_global_enabled ||
          draft.maintenance.maintenance_customer_enabled ||
          draft.maintenance.maintenance_driver_enabled ||
          draft.maintenance.maintenance_owner_enabled ||
          Boolean(draft.maintenance.maintenance_scheduled_start)
            ? 'Confirm maintenance settings'
            : 'Confirm maintenance deactivation'
        }
        description={`Summary: Global=${draft.maintenance.maintenance_global_enabled ? 'ON' : 'OFF'}, Customer=${draft.maintenance.maintenance_customer_enabled ? 'ON' : 'OFF'}, Driver=${draft.maintenance.maintenance_driver_enabled ? 'ON' : 'OFF'}, Owner=${draft.maintenance.maintenance_owner_enabled ? 'ON' : 'OFF'}${draft.maintenance.maintenance_scheduled_start ? `, Scheduled=${draft.maintenance.maintenance_scheduled_start} -> ${draft.maintenance.maintenance_scheduled_end || 'open'}` : ''}. Active deliveries, payments, wallets, and support remain available.`}
        confirmLabel="Confirm and Save"
        tone="primary"
        withReason
        reasonRequired
        minReasonLength={3}
        reasonLabel="Audit reason (mandatory, min 3 characters)"
        reasonPlaceholder="e.g. Scheduled database migration or emergency dispatch pause…"
        loading={savingSection === 'maintenance'}
        onConfirm={async (reason) => {
          await saveSection(
            'maintenance',
            {
              maintenance_global_enabled: draft.maintenance.maintenance_global_enabled,
              maintenance_customer_enabled: draft.maintenance.maintenance_customer_enabled,
              maintenance_driver_enabled: draft.maintenance.maintenance_driver_enabled,
              maintenance_owner_enabled: draft.maintenance.maintenance_owner_enabled,
              maintenance_title: draft.maintenance.maintenance_title,
              maintenance_message: draft.maintenance.maintenance_message,
              maintenance_scheduled_start: draft.maintenance.maintenance_scheduled_start,
              maintenance_scheduled_end: draft.maintenance.maintenance_scheduled_end,
            },
            reason || '',
          )
        }}
        onClose={() => setMaintConfirmOpen(false)}
      />
    </div>
  )
}
