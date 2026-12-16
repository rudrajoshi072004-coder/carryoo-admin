import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  History,
  Lock,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  TicketPercent,
  Wallet,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { StatCard } from '@/components/dashboard/StatCard'
import { ConfirmDialog, SidePanel } from '@/components/ConfirmDialog'
import { PermissionBanner } from '@/components/PermissionBanner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/context/AuthContext'
import { useAsyncData } from '@/hooks/useAsyncData'
import { getApiErrorMessage } from '@/api/client'
import { listVehicleCategories } from '@/api/services/vehicleCategories'
import {
  createAdminCoupon,
  listAdminCoupons,
  listCouponAuditLogs,
  listCouponRedemptions,
  setAdminCouponStatus,
  updateAdminCoupon,
  type AdminCoupon,
  type AdminCouponAuditRow,
  type AdminCouponInput,
  type AdminCouponRedemption,
  type AdminCouponSummary,
  type CouponDiscountType,
  type CouponFundingPolicy,
  type CouponVisibility,
} from '@/api/services/coupons'
import { notify } from '@/lib/notify'
import { formatINR } from '@/lib/utils'

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function defaultForm(): AdminCouponInput {
  const start = new Date()
  const end = new Date(Date.now() + 30 * 86400000)
  return {
    code: '',
    name: '',
    title: '',
    description: '',
    discount_type: 'flat',
    discount_value: '50.00',
    max_discount_amount: null,
    min_booking_amount: '150.00',
    valid_from: toDatetimeLocalValue(start.toISOString()),
    valid_until: toDatetimeLocalValue(end.toISOString()),
    max_uses: 100,
    per_customer_limit: 1,
    first_booking_only: false,
    service_cities: [],
    vehicle_categories: [],
    visibility: 'public',
    funding_policy: 'unapproved',
    funding_budget: null,
    active: true,
  }
}

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

function statusTone(status: string): string {
  if (status === 'active' || status === 'redeemed') return 'completed'
  if (status === 'scheduled' || status === 'reserved') return 'warning'
  if (status === 'expired' || status === 'released') return 'inactive'
  return 'cancelled'
}

function auditLabel(action: string): string {
  switch (action) {
    case 'coupon_created':
      return 'Created'
    case 'coupon_updated':
      return 'Updated'
    case 'coupon_activated':
      return 'Activated'
    case 'coupon_paused':
      return 'Paused'
    default:
      return action
  }
}

export default function Coupons() {
  const { hasPermission } = useAuth()
  const canEdit = hasPermission('offers.edit')

  const { data: vehicleCategories } = useAsyncData(listVehicleCategories, [])

  const [tab, setTab] = useState<'campaigns' | 'audit'>('campaigns')
  const [coupons, setCoupons] = useState<AdminCoupon[]>([])
  const [summary, setSummary] = useState<AdminCouponSummary | null>(null)
  const [executionEnabled, setExecutionEnabled] = useState<boolean>(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [fundingFilter, setFundingFilter] = useState('all')
  const [visibilityFilter, setVisibilityFilter] = useState('all')

  // Audit history
  const [auditRows, setAuditRows] = useState<AdminCouponAuditRow[]>([])
  const [auditLoading, setAuditLoading] = useState(false)

  // Create/Edit panel
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<AdminCoupon | null>(null)
  const [form, setForm] = useState<AdminCouponInput>(defaultForm)
  const [citiesInput, setCitiesInput] = useState('')
  const [saving, setSaving] = useState(false)

  // Redemption panel
  const [inspectCoupon, setInspectCoupon] = useState<AdminCoupon | null>(null)
  const [redemptions, setRedemptions] = useState<AdminCouponRedemption[]>([])
  const [redemptionStatus, setRedemptionStatus] = useState('all')
  const [redemptionsLoading, setRedemptionsLoading] = useState(false)

  // Status toggle confirmation
  const [statusTarget, setStatusTarget] = useState<{ coupon: AdminCoupon; nextActive: boolean } | null>(null)
  const [statusBusy, setStatusBusy] = useState(false)

  const loadCoupons = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const resp = await listAdminCoupons({
        search,
        status: statusFilter,
        discount_type: typeFilter,
        funding_policy: fundingFilter,
        visibility: visibilityFilter,
      })
      setCoupons(resp.results ?? [])
      setSummary(resp.summary ?? null)
      setExecutionEnabled(Boolean(resp.execution_enabled))
    } catch (err) {
      setError(getApiErrorMessage(err) || 'Could not load coupon campaigns.')
      setCoupons([])
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter, typeFilter, fundingFilter, visibilityFilter])

  const loadAudit = useCallback(async () => {
    setAuditLoading(true)
    try {
      const resp = await listCouponAuditLogs()
      setAuditRows(resp.results)
    } catch (err) {
      notify({ title: getApiErrorMessage(err) || 'Could not load coupon audit history.', tone: 'error' })
    } finally {
      setAuditLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCoupons()
    }, search ? 250 : 0)
    return () => window.clearTimeout(timer)
  }, [loadCoupons, search])

  useEffect(() => {
    if (tab === 'audit') {
      void loadAudit()
    }
  }, [tab, loadAudit])

  const loadRedemptions = useCallback(async (coupon: AdminCoupon, filter: string) => {
    setRedemptionsLoading(true)
    try {
      const resp = await listCouponRedemptions(coupon.id, filter)
      setRedemptions(resp.results)
    } catch (err) {
      notify({ title: getApiErrorMessage(err) || 'Could not load redemption history.', tone: 'error' })
      setRedemptions([])
    } finally {
      setRedemptionsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (inspectCoupon) {
      void loadRedemptions(inspectCoupon, redemptionStatus)
    }
  }, [inspectCoupon, redemptionStatus, loadRedemptions])

  const openCreate = () => {
    setEditing(null)
    setForm(defaultForm())
    setCitiesInput('')
    setEditorOpen(true)
  }

  const openEdit = (coupon: AdminCoupon) => {
    setEditing(coupon)
    setForm({
      code: coupon.code,
      name: coupon.name || '',
      title: coupon.title || '',
      description: coupon.description || '',
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value,
      max_discount_amount: coupon.max_discount_amount,
      min_booking_amount: coupon.min_booking_amount,
      valid_from: toDatetimeLocalValue(coupon.valid_from),
      valid_until: toDatetimeLocalValue(coupon.valid_until),
      max_uses: coupon.max_uses,
      per_customer_limit: coupon.per_customer_limit,
      first_booking_only: coupon.first_booking_only,
      service_cities: coupon.service_cities ?? [],
      vehicle_categories: coupon.vehicle_categories ?? [],
      visibility: coupon.visibility,
      funding_policy: coupon.funding_policy,
      funding_budget: coupon.funding_budget,
      active: coupon.active,
    })
    setCitiesInput((coupon.service_cities ?? []).join(', '))
    setEditorOpen(true)
  }

  const handleToggleCategory = (categoryId: string) => {
    setForm((prev) => {
      const exists = prev.vehicle_categories.includes(categoryId)
      return {
        ...prev,
        vehicle_categories: exists
          ? prev.vehicle_categories.filter((id) => id !== categoryId)
          : [...prev.vehicle_categories, categoryId],
      }
    })
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canEdit) return

    const code = form.code.trim().toUpperCase()
    if (!code) {
      notify({ title: 'Coupon code is required.', tone: 'error' })
      return
    }
    if (!form.valid_from || !form.valid_until) {
      notify({ title: 'Campaign validity start and end dates are required.', tone: 'error' })
      return
    }
    if (form.funding_policy === 'carryoo_funded' && (!form.funding_budget || Number(form.funding_budget) <= 0)) {
      notify({ title: 'Carryoo-funded coupons require a positive funding budget.', tone: 'error' })
      return
    }

    const cities = citiesInput
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)

    const payload: AdminCouponInput = {
      ...form,
      code,
      service_cities: cities,
      valid_from: new Date(form.valid_from).toISOString(),
      valid_until: new Date(form.valid_until).toISOString(),
      max_discount_amount: form.max_discount_amount?.trim() ? form.max_discount_amount.trim() : null,
      funding_budget: form.funding_budget?.trim() ? form.funding_budget.trim() : null,
    }

    setSaving(true)
    try {
      if (editing) {
        await updateAdminCoupon(editing.id, payload)
        notify({ title: `Coupon ${code} updated.`, tone: 'success' })
      } else {
        await createAdminCoupon(payload)
        notify({ title: `Coupon ${code} created.`, tone: 'success' })
      }
      setEditorOpen(false)
      await loadCoupons()
      if (tab === 'audit') await loadAudit()
    } catch (err) {
      notify({ title: getApiErrorMessage(err) || 'Failed to save coupon campaign.', tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmStatus = async (reason?: string) => {
    if (!statusTarget) return
    setStatusBusy(true)
    try {
      await setAdminCouponStatus(statusTarget.coupon.id, statusTarget.nextActive, reason)
      notify({
        title: `Coupon ${statusTarget.coupon.code} ${statusTarget.nextActive ? 'activated' : 'paused'}.`,
        tone: 'success',
      })
      setStatusTarget(null)
      await loadCoupons()
      if (tab === 'audit') await loadAudit()
    } catch (err) {
      notify({ title: getApiErrorMessage(err) || 'Could not update coupon status.', tone: 'error' })
    } finally {
      setStatusBusy(false)
    }
  }

  const couponColumns: DataTableColumn<AdminCoupon>[] = useMemo(
    () => [
      {
        key: 'code',
        header: 'Campaign',
        render: (row) => (
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold tracking-wide text-foreground">
                {row.code}
              </span>
              {row.visibility === 'private' ? (
                <Badge variant="outline" className="text-[10px]">
                  Private
                </Badge>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">{row.name || row.title || '—'}</p>
          </div>
        ),
      },
      {
        key: 'discount',
        header: 'Discount',
        render: (row) => (
          <div className="space-y-0.5 text-xs">
            <p className="font-medium text-foreground">
              {row.discount_type === 'percentage'
                ? `${Number(row.discount_value)}% off`
                : `${formatINR(Number(row.discount_value))} flat`}
            </p>
            <p className="text-muted-foreground">
              Min {formatINR(Number(row.min_booking_amount || 0))}
              {row.max_discount_amount ? ` · Cap ${formatINR(Number(row.max_discount_amount))}` : ''}
            </p>
          </div>
        ),
      },
      {
        key: 'eligibility',
        header: 'Limits & Eligibility',
        render: (row) => (
          <div className="space-y-0.5 text-xs text-muted-foreground">
            <p className="text-foreground">
              {row.used_count} / {row.max_uses} used · {row.per_customer_limit}/user
            </p>
            <p>
              {row.first_booking_only ? 'First booking · ' : ''}
              {row.service_cities?.length ? row.service_cities.join(', ') : 'All cities'}
            </p>
            {row.vehicle_category_names?.length ? (
              <p className="truncate max-w-[180px]">{row.vehicle_category_names.join(', ')}</p>
            ) : null}
          </div>
        ),
      },
      {
        key: 'funding',
        header: 'Funding',
        render: (row) => (
          <div className="space-y-0.5 text-xs">
            <div className="flex items-center gap-1.5">
              <Badge
                variant={row.funding_policy === 'carryoo_funded' ? 'secondary' : 'outline'}
                className="text-[10px]"
              >
                {row.funding_policy === 'carryoo_funded' ? 'Carryoo Funded' : 'Unapproved'}
              </Badge>
            </div>
            {row.funding_budget !== null ? (
              <p className="text-muted-foreground">
                Budget {formatINR(Number(row.funding_budget))} · Rem{' '}
                <span className="font-medium text-foreground">
                  {formatINR(Number(row.funding_remaining ?? 0))}
                </span>
              </p>
            ) : (
              <p className="text-muted-foreground">No budget set</p>
            )}
            <p className="text-[11px] text-muted-foreground">
              Res {formatINR(Number(row.funding_reserved || 0))} · Red{' '}
              {formatINR(Number(row.funding_redeemed || 0))}
            </p>
          </div>
        ),
      },
      {
        key: 'validity',
        header: 'Validity',
        render: (row) => (
          <div className="space-y-0.5 text-xs text-muted-foreground">
            <p>{formatDate(row.valid_from)}</p>
            <p>to {formatDate(row.valid_until)}</p>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) => (
          <div className="space-y-1">
            <StatusBadge status={row.campaign_status} tone={statusTone(row.campaign_status)} />
            <p className="text-[11px] text-muted-foreground">
              {row.execution_active ? 'Execution live' : 'Configured only'}
            </p>
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        render: (row) => (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              title="View redemptions"
              onClick={() => {
                setRedemptionStatus('all')
                setInspectCoupon(row)
              }}
            >
              <Eye className="h-4 w-4" />
            </Button>
            {canEdit ? (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  title="Edit campaign"
                  onClick={() => openEdit(row)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  title={row.active ? 'Pause campaign' : 'Activate campaign'}
                  onClick={() => setStatusTarget({ coupon: row, nextActive: !row.active })}
                >
                  {row.active ? (
                    <PauseCircle className="h-4 w-4 text-amber-600" />
                  ) : (
                    <PlayCircle className="h-4 w-4 text-emerald-600" />
                  )}
                </Button>
              </>
            ) : null}
          </div>
        ),
      },
    ],
    [canEdit],
  )

  const redemptionColumns: DataTableColumn<AdminCouponRedemption>[] = useMemo(
    () => [
      {
        key: 'customer',
        header: 'Customer',
        render: (row) => (
          <div className="text-xs">
            <p className="font-medium text-foreground">{row.customer_name}</p>
            <p className="text-muted-foreground">{row.customer_phone}</p>
          </div>
        ),
      },
      {
        key: 'booking',
        header: 'Booking',
        render: (row) => (
          <span className="font-mono text-[11px] text-muted-foreground">
            {row.booking.slice(0, 8)}…
          </span>
        ),
      },
      {
        key: 'amounts',
        header: 'Amounts',
        render: (row) => (
          <div className="text-xs">
            <p className="text-foreground">
              Pay {formatINR(Number(row.payable_amount))} (orig {formatINR(Number(row.original_fare))})
            </p>
            <p className="text-muted-foreground">Discount {formatINR(Number(row.discount_amount))}</p>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) => <StatusBadge status={row.status} tone={statusTone(row.status)} />,
      },
      {
        key: 'created_at',
        header: 'Created',
        render: (row) => <span className="text-xs text-muted-foreground">{formatDate(row.created_at)}</span>,
      },
    ],
    [],
  )

  const auditColumns: DataTableColumn<AdminCouponAuditRow>[] = useMemo(
    () => [
      {
        key: 'action',
        header: 'Action',
        render: (row) => (
          <Badge variant="outline" className="text-[11px]">
            {auditLabel(row.action)}
          </Badge>
        ),
      },
      {
        key: 'code',
        header: 'Coupon',
        render: (row) => (
          <span className="font-mono text-xs font-medium text-foreground">
            {String(row.metadata?.code ?? row.target_id.slice(0, 8))}
          </span>
        ),
      },
      {
        key: 'actor',
        header: 'Admin',
        render: (row) => (
          <div className="text-xs">
            <p className="font-medium text-foreground">{row.actor_phone}</p>
            <p className="capitalize text-muted-foreground">{row.actor_role || 'system'}</p>
          </div>
        ),
      },
      {
        key: 'details',
        header: 'Details',
        render: (row) => {
          const changed = Array.isArray(row.metadata?.changed_fields)
            ? (row.metadata.changed_fields as string[]).join(', ')
            : ''
          const reason = typeof row.metadata?.reason === 'string' ? row.metadata.reason : ''
          return (
            <div className="text-xs text-muted-foreground">
              {changed ? <p>Fields: {changed}</p> : null}
              {reason ? <p>Reason: {reason}</p> : null}
              {!changed && !reason ? (
                <p>
                  {String(row.metadata?.funding_policy ?? 'unapproved')} · Budget{' '}
                  {row.metadata?.funding_budget ? formatINR(Number(row.metadata.funding_budget)) : '—'}
                </p>
              ) : null}
            </div>
          )
        },
      },
      {
        key: 'created_at',
        header: 'Timestamp',
        render: (row) => <span className="text-xs text-muted-foreground">{formatDate(row.created_at)}</span>,
      },
    ],
    [],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coupon Campaigns"
        subtitle="Configure customer discounts, funding budgets, redemption limits, and monitor live campaign usage."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadCoupons()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh
            </Button>
            {canEdit ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="mr-2 h-4 w-4" />
                Create Coupon
              </Button>
            ) : null}
          </div>
        }
      />

      {!canEdit ? (
        <PermissionBanner message="Read-only view: your role can monitor coupon budgets, redemptions, and audit history, but cannot create or modify campaigns." />
      ) : null}

      <Card className={executionEnabled ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20' : 'border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/20'}>
        <CardContent className="flex items-start gap-3 p-4">
          {executionEnabled ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          )}
          <div className="space-y-0.5 text-sm">
            <p className="font-medium text-foreground">
              {executionEnabled
                ? 'Coupon execution flag is ENABLED on this backend.'
                : 'Coupon execution flag is DISABLED (COUPON_CAMPAIGN_EXECUTION_ENABLED = false).'}
            </p>
            <p className="text-xs text-muted-foreground">
              {executionEnabled
                ? 'Active Carryoo-funded coupons within their budget and validity window can reserve and redeem funds at checkout.'
                : 'Campaigns created here are saved as configured records only and will not reserve or redeem funding until execution is enabled.'}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Campaigns"
          value={String(summary?.total_campaigns ?? 0)}
          icon={TicketPercent}
        />
        <StatCard
          title="Total Funding Budget"
          value={formatINR(Number(summary?.total_funding_budget ?? 0))}
          icon={Wallet}
        />
        <StatCard
          title="Reserved Funding"
          value={formatINR(Number(summary?.total_funding_reserved ?? 0))}
          icon={History}
        />
        <StatCard
          title="Remaining Funding"
          value={formatINR(Number(summary?.total_funding_remaining ?? 0))}
          icon={CheckCircle2}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Configured active: {summary?.active_configured ?? 0} · Execution live:{' '}
        {summary?.execution_enabled_count ?? 0} · Redeemed:{' '}
        {formatINR(Number(summary?.total_funding_redeemed ?? 0))} · Carryoo-funded:{' '}
        {summary?.funded_count ?? 0} · Total uses: {summary?.total_uses ?? 0}
      </p>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'campaigns' | 'audit')}>
        <TabsList>
          <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
          <TabsTrigger value="audit">Audit History</TabsTrigger>
        </TabsList>

        <TabsContent value="campaigns" className="space-y-4">
          <TableToolbar>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search code or campaign name..."
            />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="scheduled">Scheduled</SelectItem>
                <SelectItem value="paused">Paused</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="Discount" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="flat">Flat</SelectItem>
                <SelectItem value="percentage">Percentage</SelectItem>
              </SelectContent>
            </Select>
            <Select value={fundingFilter} onValueChange={setFundingFilter}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Funding" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All funding</SelectItem>
                <SelectItem value="carryoo_funded">Carryoo funded</SelectItem>
                <SelectItem value="unapproved">Unapproved</SelectItem>
              </SelectContent>
            </Select>
            <Select value={visibilityFilter} onValueChange={setVisibilityFilter}>
              <SelectTrigger className="w-[130px]">
                <SelectValue placeholder="Visibility" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All visibility</SelectItem>
                <SelectItem value="public">Public</SelectItem>
                <SelectItem value="private">Private</SelectItem>
              </SelectContent>
            </Select>
          </TableToolbar>

          {error ? (
            <Card className="border-destructive/30">
              <CardContent className="p-4 text-sm text-destructive">{error}</CardContent>
            </Card>
          ) : null}

          <DataTable
            columns={couponColumns}
            data={coupons}
            getRowKey={(row) => row.id}
            loading={loading}
            emptyTitle="No coupon campaigns found"
            emptyDescription={
              canEdit
                ? 'Create a coupon campaign to configure discounts and funding budgets.'
                : 'No coupon campaigns match the current filters.'
            }
          />
        </TabsContent>

        <TabsContent value="audit" className="space-y-4">
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => void loadAudit()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh Audit Log
            </Button>
          </div>
          <DataTable
            columns={auditColumns}
            data={auditRows}
            getRowKey={(row) => row.id}
            loading={auditLoading}
            emptyTitle="No coupon audit entries yet"
            emptyDescription="Administrative coupon changes will appear here."
          />
        </TabsContent>
      </Tabs>

      {/* Create / Edit Coupon SidePanel */}
      <SidePanel
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? `Edit Coupon · ${editing.code}` : 'Create Coupon Campaign'}
      >
        <form className="space-y-4" onSubmit={handleSave}>
          {editing?.has_redemptions ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                This coupon has reservations or redemptions. Code, discount type/value, max discount, and
                funding policy are locked. You may adjust dates, description, visibility, or raise budget/limits.
              </span>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Code *</label>
              <Input
                value={form.code}
                disabled={Boolean(editing?.has_redemptions)}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                placeholder="SAVE50"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Visibility</label>
              <Select
                value={form.visibility}
                onValueChange={(v) => setForm((p) => ({ ...p, visibility: v as CouponVisibility }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">Public</SelectItem>
                  <SelectItem value="private">Private</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Campaign Name</label>
              <Input
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Launch Offer"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Display Title</label>
              <Input
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="₹50 off your delivery"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium">Description</label>
            <textarea
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Terms or notes for this campaign"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Discount Type *</label>
              <Select
                value={form.discount_type}
                disabled={Boolean(editing?.has_redemptions)}
                onValueChange={(v) => setForm((p) => ({ ...p, discount_type: v as CouponDiscountType }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="flat">Fixed amount (₹)</SelectItem>
                  <SelectItem value="percentage">Percentage (%)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Discount Value *</label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                disabled={Boolean(editing?.has_redemptions)}
                value={form.discount_value}
                onChange={(e) => setForm((p) => ({ ...p, discount_value: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Min Booking Fare (₹)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={form.min_booking_amount}
                onChange={(e) => setForm((p) => ({ ...p, min_booking_amount: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Max Discount Cap (₹)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                disabled={Boolean(editing?.has_redemptions)}
                value={form.max_discount_amount ?? ''}
                onChange={(e) =>
                  setForm((p) => ({ ...p, max_discount_amount: e.target.value || null }))
                }
                placeholder="Optional"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Valid From *</label>
              <Input
                type="datetime-local"
                value={form.valid_from}
                onChange={(e) => setForm((p) => ({ ...p, valid_from: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Valid Until *</label>
              <Input
                type="datetime-local"
                value={form.valid_until}
                onChange={(e) => setForm((p) => ({ ...p, valid_until: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Overall Limit (max uses) *</label>
              <Input
                type="number"
                min="1"
                value={form.max_uses}
                onChange={(e) => setForm((p) => ({ ...p, max_uses: Number(e.target.value) || 1 }))}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Per-Customer Limit *</label>
              <Input
                type="number"
                min="1"
                value={form.per_customer_limit}
                onChange={(e) =>
                  setForm((p) => ({ ...p, per_customer_limit: Number(e.target.value) || 1 }))
                }
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Funding Policy</label>
              <Select
                value={form.funding_policy}
                disabled={Boolean(editing?.has_redemptions)}
                onValueChange={(v) => setForm((p) => ({ ...p, funding_policy: v as CouponFundingPolicy }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unapproved">Unapproved (advisory)</SelectItem>
                  <SelectItem value="carryoo_funded">Carryoo funded</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">
                Funding Budget (₹){form.funding_policy === 'carryoo_funded' ? ' *' : ''}
              </label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={form.funding_budget ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, funding_budget: e.target.value || null }))}
                placeholder={form.funding_policy === 'carryoo_funded' ? 'Required' : 'Optional'}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium">Service Cities (comma-separated, blank = all)</label>
            <Input
              value={citiesInput}
              onChange={(e) => setCitiesInput(e.target.value)}
              placeholder="Nashik, Pune"
            />
          </div>

          {vehicleCategories?.length ? (
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Vehicle Categories (none selected = all)</label>
              <div className="grid grid-cols-2 gap-2 rounded-md border border-border p-2.5">
                {vehicleCategories.map((cat) => (
                  <label key={cat.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={form.vehicle_categories.includes(cat.id)}
                      onChange={() => handleToggleCategory(cat.id)}
                    />
                    <span className="truncate">{cat.name}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex items-center gap-6 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={form.first_booking_only}
                onChange={(e) => setForm((p) => ({ ...p, first_booking_only: e.target.checked }))}
              />
              First booking only
            </label>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
              />
              Active (configured)
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Coupon'}
            </Button>
          </div>
        </form>
      </SidePanel>

      {/* Redemption History SidePanel */}
      <SidePanel
        open={Boolean(inspectCoupon)}
        onClose={() => setInspectCoupon(null)}
        title={inspectCoupon ? `Redemptions · ${inspectCoupon.code}` : 'Redemptions'}
      >
        {inspectCoupon ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs">
              <div>
                <p className="text-muted-foreground">Budget</p>
                <p className="font-semibold">
                  {inspectCoupon.funding_budget ? formatINR(Number(inspectCoupon.funding_budget)) : '—'}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Reserved</p>
                <p className="font-semibold">{formatINR(Number(inspectCoupon.funding_reserved || 0))}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Redeemed</p>
                <p className="font-semibold">{formatINR(Number(inspectCoupon.funding_redeemed || 0))}</p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                Reserved: {inspectCoupon.reserved_count} · Redeemed: {inspectCoupon.redeemed_count} ·
                Released: {inspectCoupon.released_count}
              </span>
              <Select value={redemptionStatus} onValueChange={setRedemptionStatus}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="reserved">Reserved</SelectItem>
                  <SelectItem value="redeemed">Redeemed</SelectItem>
                  <SelectItem value="released">Released</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DataTable
              columns={redemptionColumns}
              data={redemptions}
              getRowKey={(row) => row.id}
              loading={redemptionsLoading}
              emptyTitle="No redemptions recorded"
              emptyDescription="No bookings match this redemption status."
            />
          </div>
        ) : null}
      </SidePanel>

      {/* Activate / Pause Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={
          statusTarget?.nextActive
            ? `Activate coupon ${statusTarget.coupon.code}?`
            : `Pause coupon ${statusTarget?.coupon.code ?? ''}?`
        }
        description={
          statusTarget?.nextActive
            ? 'This marks the campaign active. Execution still requires COUPON_CAMPAIGN_EXECUTION_ENABLED on the backend.'
            : 'Pausing prevents new reservations. Existing accepted reservations remain protected.'
        }
        confirmLabel={statusTarget?.nextActive ? 'Activate Campaign' : 'Pause Campaign'}
        withReason
        minReasonLength={3}
        loading={statusBusy}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmStatus}
      />
    </div>
  )
}
