import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Eye,
  RefreshCw,
  Send,
  Smartphone,
  Users,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  fetchAdminNotifications,
  markAdminNotificationRead,
  type AdminNotificationItem,
} from '@/api/services/gstInvoices'
import {
  cancelNotificationCampaign,
  createNotificationCampaign,
  fetchCampaignMeta,
  fetchNotificationCampaignDetail,
  listNotificationCampaigns,
  previewCampaignAudience,
  retryNotificationCampaign,
  searchCampaignRecipients,
  type AudiencePreviewResult,
  type AudienceType,
  type NotificationCampaignMeta,
  type NotificationCampaignRecord,
  type NotificationCategory,
  type NotificationChannel,
  type NotificationPriority,
  type RecipientSearchUser,
} from '@/api/services/notifications'
import { ConfirmDialog, SidePanel } from '@/components/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAdminLanguage } from '@/i18n/LanguageContext'

const PAGE_SIZE = 10

function formatIstTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function audienceLabel(af: NotificationCampaignRecord['audience_filter']): string {
  if (!af) return 'All'
  if (af.audience_type === 'roles' && af.roles?.length) {
    return `Roles: ${af.roles.join(', ')}`
  }
  if (af.audience_type === 'users' && af.user_ids?.length) {
    return `${af.user_ids.length} selected user(s)`
  }
  const base =
    af.audience_type === 'all'
      ? 'All Mobile Users'
      : af.audience_type === 'customers'
        ? 'Customers'
        : af.audience_type === 'drivers'
          ? 'Drivers'
          : af.audience_type === 'owners'
            ? 'Fleet Owners'
            : af.audience_type
  return af.city ? `${base} (${af.city})` : base
}

type ComposeState = {
  title: string
  message: string
  category: NotificationCategory
  priority: NotificationPriority
  channels: NotificationChannel[]
  audience_type: AudienceType
  roles: string[]
  city: string
  vehicle_category_id: string
  verified_drivers_only: boolean
  deep_link: string
  scheduled_at: string
  selectedUsers: RecipientSearchUser[]
}

const initialCompose: ComposeState = {
  title: '',
  message: '',
  category: 'general',
  priority: 'normal',
  channels: ['in_app', 'push'],
  audience_type: 'all',
  roles: [],
  city: '',
  vehicle_category_id: '',
  verified_drivers_only: false,
  deep_link: '',
  scheduled_at: '',
  selectedUsers: [],
}

export default function Notifications() {
  const navigate = useNavigate()
  const { t } = useAdminLanguage()

  // Inbound Admin Alerts (GST & Platform)
  const [adminAlerts, setAdminAlerts] = useState<AdminNotificationItem[]>([])
  const [alertsLoading, setAlertsLoading] = useState(true)

  // Outbound Campaigns State
  const [meta, setMeta] = useState<NotificationCampaignMeta | null>(null)
  const [campaigns, setCampaigns] = useState<NotificationCampaignRecord[]>([])
  const [totalCampaigns, setTotalCampaigns] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [page, setPage] = useState(1)

  // Compose & Preview State
  const [composeOpen, setComposeOpen] = useState(false)
  const [compose, setCompose] = useState<ComposeState>(initialCompose)
  const [preview, setPreview] = useState<AudiencePreviewResult | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [recipientQuery, setRecipientQuery] = useState('')
  const [recipientResults, setRecipientResults] = useState<RecipientSearchUser[]>([])
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [largeConfirmChecked, setLargeConfirmChecked] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Detail Drawer State
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [selectedCampaign, setSelectedCampaign] = useState<NotificationCampaignRecord | null>(null)
  const [actionBusy, setActionBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    setAlertsLoading(true)
    void fetchAdminNotifications({ page_size: 25 })
      .then((res) => {
        if (!cancelled) setAdminAlerts(res.results)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAlertsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const loadCampaigns = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [metaRes, listRes] = await Promise.all([
        meta ? Promise.resolve(meta) : fetchCampaignMeta(),
        listNotificationCampaigns({
          page,
          page_size: PAGE_SIZE,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          category: categoryFilter !== 'all' ? categoryFilter : undefined,
          search: search.trim() || undefined,
        }),
      ])
      if (!meta) setMeta(metaRes)
      setCampaigns(listRes.results)
      setTotalCampaigns(listRes.count)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Failed to load notification campaigns.'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }, [meta, page, statusFilter, categoryFilter, search])

  useEffect(() => {
    void loadCampaigns()
  }, [loadCampaigns])

  const handleMarkAlertRead = async (item: AdminNotificationItem, targetRoute?: string) => {
    if (!item.is_read) {
      try {
        await markAdminNotificationRead(item.id)
        setAdminAlerts((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, is_read: true } : row)),
        )
        window.dispatchEvent(new Event('carryoo:notifications-updated'))
      } catch {
        // Keep navigation functional
      }
    }
    if (targetRoute) {
      navigate(targetRoute)
    }
  }

  const buildAudienceFilter = useCallback(
    () => ({
      audience_type: compose.audience_type,
      roles: compose.audience_type === 'roles' ? compose.roles : [],
      user_ids: compose.selectedUsers.map((u) => u.id),
      city: compose.city,
      vehicle_category_id: compose.vehicle_category_id,
      verified_drivers_only: compose.verified_drivers_only,
    }),
    [compose],
  )

  const handlePreviewAudience = useCallback(async () => {
    setPreviewLoading(true)
    try {
      const res = await previewCampaignAudience({
        category: compose.category,
        audience_filter: buildAudienceFilter(),
      })
      setPreview(res)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Preview failed.'
      toast.error('Audience preview failed', { description: msg })
    } finally {
      setPreviewLoading(false)
    }
  }, [compose.category, buildAudienceFilter])

  useEffect(() => {
    if (!composeOpen) return
    const timer = setTimeout(() => {
      if (compose.audience_type === 'roles' && compose.roles.length === 0) return
      if (compose.audience_type === 'users' && compose.selectedUsers.length === 0) {
        setPreview(null)
        return
      }
      void handlePreviewAudience()
    }, 300)
    return () => clearTimeout(timer)
  }, [composeOpen, compose.audience_type, compose.roles, compose.selectedUsers, compose.city, compose.vehicle_category_id, compose.verified_drivers_only, compose.category, handlePreviewAudience])

  useEffect(() => {
    if (!composeOpen || !recipientQuery.trim()) {
      setRecipientResults([])
      return
    }
    const timer = setTimeout(() => {
      void searchCampaignRecipients({ q: recipientQuery.trim() })
        .then(setRecipientResults)
        .catch(() => setRecipientResults([]))
    }, 250)
    return () => clearTimeout(timer)
  }, [composeOpen, recipientQuery])

  const openSendConfirm = async () => {
    if (!compose.title.trim() || !compose.message.trim()) {
      toast.warning('Missing fields', { description: 'Enter both a title and message.' })
      return
    }
    if (compose.channels.length === 0) {
      toast.warning('Select channel', { description: 'Choose In-App and/or Push.' })
      return
    }
    await handlePreviewAudience()
    setLargeConfirmChecked(false)
    setConfirmOpen(true)
  }

  const handleConfirmSend = async () => {
    if (submitting) return
    if (preview?.requires_confirmation && !largeConfirmChecked) {
      toast.warning('Confirmation required', {
        description: `Check the box to confirm sending to ${preview.recipient_count} recipients.`,
      })
      return
    }
    setSubmitting(true)
    const idemKey =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `ntf-${Date.now()}`
    try {
      const scheduledIso = compose.scheduled_at
        ? new Date(`${compose.scheduled_at}:00+05:30`).toISOString()
        : undefined
      const created = await createNotificationCampaign(
        {
          title: compose.title.trim(),
          message: compose.message.trim(),
          category: compose.category,
          priority: compose.priority,
          channels: compose.channels,
          deep_link: compose.deep_link || undefined,
          scheduled_at: scheduledIso,
          confirm_large_broadcast: preview?.requires_confirmation ? largeConfirmChecked : undefined,
          audience_filter: buildAudienceFilter(),
        },
        idemKey,
      )
      toast.success('Campaign persisted', {
        description: `${created.campaign_code} targeting ${created.recipient_count} recipient(s) (${created.status}).`,
      })
      setConfirmOpen(false)
      setComposeOpen(false)
      setCompose(initialCompose)
      setPreview(null)
      await loadCampaigns()
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Failed to create notification campaign.'
      toast.error('Send failed', { description: msg })
    } finally {
      setSubmitting(false)
    }
  }

  const handleOpenDetail = useCallback(async (campaign: NotificationCampaignRecord) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setSelectedCampaign(campaign)
    try {
      const full = await fetchNotificationCampaignDetail(campaign.id)
      setSelectedCampaign(full)
    } catch {
      // Keep summary data visible
    } finally {
      setDetailLoading(false)
    }
  }, [])

  const handleRetryCampaign = async (campaignId: string) => {
    if (actionBusy) return
    setActionBusy(true)
    try {
      const res = await retryNotificationCampaign(campaignId)
      toast.success('Retry queued', { description: `Requeued ${res.requeued} attempt(s).` })
      setSelectedCampaign(res.campaign)
      await loadCampaigns()
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Retry failed.'
      toast.error('Retry failed', { description: msg })
    } finally {
      setActionBusy(false)
    }
  }

  const handleCancelCampaign = async (campaignId: string) => {
    if (actionBusy) return
    setActionBusy(true)
    try {
      const updated = await cancelNotificationCampaign(campaignId)
      toast.success('Campaign cancelled', { description: updated.campaign_code })
      setSelectedCampaign(updated)
      await loadCampaigns()
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Cancel failed.'
      toast.error('Cancel failed', { description: msg })
    } finally {
      setActionBusy(false)
    }
  }

  const columns: DataTableColumn<NotificationCampaignRecord>[] = useMemo(
    () => [
      {
        key: 'title',
        header: 'Campaign',
        render: (c) => (
          <div className="max-w-[260px]">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] text-muted-foreground">{c.campaign_code}</span>
              {c.priority === 'high' ? <Badge variant="warning">High</Badge> : null}
            </div>
            <p className="truncate text-xs font-medium text-foreground">{c.title}</p>
            <p className="truncate text-[11px] text-muted-foreground">{c.message}</p>
          </div>
        ),
      },
      {
        key: 'category',
        header: 'Category',
        render: (c) => <Badge variant="outline">{c.category}</Badge>,
      },
      {
        key: 'audience',
        header: 'Audience',
        render: (c) => (
          <div className="text-xs">
            <p className="font-medium text-foreground">{audienceLabel(c.audience_filter)}</p>
            <p className="text-[11px] text-muted-foreground">
              {(c.channels ?? []).join(' + ') || 'in_app'}
            </p>
          </div>
        ),
      },
      {
        key: 'recipients',
        header: 'Recipients',
        align: 'right',
        render: (c) => (
          <div className="text-right font-mono text-xs tabular-nums">
            <p className="font-medium text-foreground">{c.recipient_count.toLocaleString('en-IN')}</p>
            {c.stats ? (
              <p className="text-[11px] text-muted-foreground">
                {c.stats.push_accepted} push · {c.stats.read_count} read
              </p>
            ) : null}
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (c) => (
          <StatusBadge
            status={c.status}
            tone={
              c.status === 'completed'
                ? 'completed'
                : c.status === 'failed' || c.status === 'cancelled'
                  ? 'cancelled'
                  : c.status === 'partial_failed'
                    ? 'warning'
                    : 'info'
            }
          />
        ),
      },
      {
        key: 'created_at',
        header: 'Created (IST)',
        render: (c) => (
          <div className="text-xs whitespace-nowrap">
            <p className="text-foreground">{formatIstTimestamp(c.created_at)}</p>
            <p className="text-[11px] text-muted-foreground">{c.sender}</p>
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (c) => (
          <Button variant="outline" size="sm" onClick={() => void handleOpenDetail(c)}>
            <Eye className="h-3.5 w-3.5" />
            Details
          </Button>
        ),
      },
    ],
    [handleOpenDetail],
  )

  const canSend = meta?.permissions?.can_send ?? false
  const canBroadcast = meta?.permissions?.can_broadcast ?? false

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.notifications.title')}
        subtitle={t('pages.notifications.subtitle')}
        crumbs={[{ label: 'Platform' }, { label: 'Notifications' }]}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadCampaigns()} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            {canSend ? (
              <Button
                size="sm"
                onClick={() => {
                  setCompose((current) => ({
                    ...current,
                    audience_type: canBroadcast ? current.audience_type : 'users',
                  }))
                  setComposeOpen(true)
                }}
              >
                <Send className="h-3.5 w-3.5" />
                New Campaign
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Inbound Admin Alerts (GST & Platform) */}
      <Card>
        <CardHeader>
          <CardTitle>GST &amp; Platform Alerts</CardTitle>
          <CardDescription>Live inbound admin notifications from backend</CardDescription>
        </CardHeader>
        <CardContent>
          {alertsLoading ? (
            <p className="text-xs text-muted-foreground">Loading alerts…</p>
          ) : adminAlerts.length === 0 ? (
            <p className="text-xs text-muted-foreground">No unread or recent alerts.</p>
          ) : (
            <div className="space-y-2.5">
              {adminAlerts.map((alert) => {
                const route =
                  typeof alert.payload?.route === 'string' && alert.payload.route
                    ? alert.payload.route
                    : alert.payload?.booking_id
                      ? `/gst-invoices?booking=${encodeURIComponent(String(alert.payload.booking_id))}`
                      : undefined
                return (
                  <div
                    key={alert.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-4 py-3 ${
                      alert.is_read ? 'bg-card' : 'bg-accent/60'
                    }`}
                  >
                    <div className="space-y-0.5 text-xs">
                      <div className="flex items-center gap-2 font-semibold text-foreground">
                        <span>{alert.title}</span>
                        {!alert.is_read ? <Badge variant="default">New</Badge> : null}
                      </div>
                      <p className="text-muted-foreground">{alert.message}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatIstTimestamp(alert.created_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {!alert.is_read ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void handleMarkAlertRead(alert)}
                        >
                          Mark read
                        </Button>
                      ) : null}
                      {route ? (
                        <Button
                          size="sm"
                          onClick={() => void handleMarkAlertRead(alert, route)}
                        >
                          Open
                        </Button>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Outbound Notification Campaigns History */}
      <Card>
        <CardHeader>
          <CardTitle>Outbound Notification Campaigns</CardTitle>
          <CardDescription>
            Database-persisted mobile push and in-app campaigns with delivery tracking
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <TableToolbar>
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v)
                setPage(1)
              }}
              placeholder="Search campaign code, title, message…"
              ariaLabel="Search notification campaigns"
            />
            <Select
              value={categoryFilter}
              onValueChange={(v) => {
                setCategoryFilter(v)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-[170px]" aria-label="Filter by category">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {(meta?.categories ?? []).map((cat) => (
                  <SelectItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-[150px]" aria-label="Filter by status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="queued">Queued</SelectItem>
                <SelectItem value="scheduled">Scheduled</SelectItem>
                <SelectItem value="processing">Processing</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="partial_failed">Partial Failed</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </TableToolbar>

          <DataTable
            columns={columns}
            data={campaigns}
            getRowKey={(c) => c.id}
            loading={loading}
            error={error}
            onRetry={() => void loadCampaigns()}
            emptyTitle="No notification campaigns yet"
            emptyDescription="Create a campaign above to send persistent push and in-app notifications."
            pagination={{
              page,
              totalPages: Math.max(1, Math.ceil(totalCampaigns / PAGE_SIZE)),
              total: totalCampaigns,
              pageSize: PAGE_SIZE,
              onPageChange: setPage,
            }}
          />
        </CardContent>
      </Card>

      {/* Compose Campaign Drawer */}
      <SidePanel
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="Compose Notification Campaign"
        width={560}
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Category</label>
              <Select
                value={compose.category}
                onValueChange={(v) =>
                  setCompose((s) => ({ ...s, category: v as NotificationCategory }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(meta?.categories ?? [{ value: 'general', label: 'General Announcement' }]).map(
                    (cat) => (
                      <SelectItem key={cat.value} value={cat.value}>
                        {cat.label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Priority</label>
              <Select
                value={compose.priority}
                onValueChange={(v) =>
                  setCompose((s) => ({ ...s, priority: v as NotificationPriority }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Title (max 140 chars)</label>
            <Input
              maxLength={140}
              value={compose.title}
              onChange={(e) => setCompose((s) => ({ ...s, title: e.target.value }))}
              placeholder="e.g. Scheduled maintenance tonight 11:30 PM IST"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Message</label>
            <textarea
              rows={3}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              value={compose.message}
              onChange={(e) => setCompose((s) => ({ ...s, message: e.target.value }))}
              placeholder="Clear message body for mobile inbox and push notification…"
            />
          </div>

          {/* Delivery Channels */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Delivery Channels</label>
            <div className="flex gap-2">
              {(['in_app', 'push'] as NotificationChannel[]).map((ch) => {
                const active = compose.channels.includes(ch)
                return (
                  <Button
                    key={ch}
                    type="button"
                    size="sm"
                    variant={active ? 'default' : 'outline'}
                    onClick={() =>
                      setCompose((s) => ({
                        ...s,
                        channels: active
                          ? s.channels.filter((x) => x !== ch)
                          : [...s.channels, ch],
                      }))
                    }
                  >
                    {ch === 'in_app' ? <Bell className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />}
                    {ch === 'in_app' ? 'In-App Inbox' : 'Mobile Push'}
                  </Button>
                )
              })}
            </div>
          </div>

          {/* Audience Targeting */}
          <div className="space-y-3 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Users className="h-3.5 w-3.5" />
                Audience Targeting
              </span>
              <Badge variant={preview ? 'info' : 'outline'}>
                {previewLoading
                  ? 'Counting…'
                  : preview
                    ? `${preview.recipient_count.toLocaleString('en-IN')} eligible recipient(s)`
                    : 'Select audience'}
              </Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">Audience Type</label>
                <Select
                  value={compose.audience_type}
                  onValueChange={(v) =>
                    setCompose((s) => ({ ...s, audience_type: v as AudienceType }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {canBroadcast ? <SelectItem value="all">All Eligible Mobile Users</SelectItem> : null}
                    {canBroadcast ? <SelectItem value="customers">Customers Only</SelectItem> : null}
                    {canBroadcast ? <SelectItem value="drivers">Drivers Only</SelectItem> : null}
                    {canBroadcast ? <SelectItem value="owners">Fleet Owners Only</SelectItem> : null}
                    {canBroadcast ? <SelectItem value="roles">Multiple Roles</SelectItem> : null}
                    <SelectItem value="users">Specific Individual Users</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">City Filter (optional)</label>
                <Select
                  value={compose.city || 'all'}
                  onValueChange={(v) =>
                    setCompose((s) => ({ ...s, city: v === 'all' ? '' : v }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All cities" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Cities</SelectItem>
                    {(meta?.cities ?? []).map((city) => (
                      <SelectItem key={city} value={city}>
                        {city}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {compose.audience_type === 'roles' ? (
              <div className="flex flex-wrap gap-1.5">
                {(meta?.targetable_roles ?? ['customer', 'driver', 'fleet_driver', 'fleet_owner']).map(
                  (role) => {
                    const selected = compose.roles.includes(role)
                    return (
                      <Button
                        key={role}
                        type="button"
                        size="sm"
                        variant={selected ? 'default' : 'outline'}
                        onClick={() =>
                          setCompose((s) => ({
                            ...s,
                            roles: selected
                              ? s.roles.filter((r) => r !== role)
                              : [...s.roles, role],
                          }))
                        }
                      >
                        {role}
                      </Button>
                    )
                  },
                )}
              </div>
            ) : null}

            {(compose.audience_type === 'drivers' || compose.audience_type === 'roles') && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-[11px] text-muted-foreground">Vehicle Category</label>
                  <Select
                    value={compose.vehicle_category_id || 'all'}
                    onValueChange={(v) =>
                      setCompose((s) => ({
                        ...s,
                        vehicle_category_id: v === 'all' ? '' : v,
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Any Vehicle Category</SelectItem>
                      {(meta?.vehicle_categories ?? []).map((vc) => (
                        <SelectItem key={vc.id} value={vc.id}>
                          {vc.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <label className="flex items-center gap-2 pt-5 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={compose.verified_drivers_only}
                    onChange={(e) =>
                      setCompose((s) => ({ ...s, verified_drivers_only: e.target.checked }))
                    }
                  />
                  Verified (KYC approved) drivers only
                </label>
              </div>
            )}

            {compose.audience_type === 'users' ? (
              <div className="space-y-2">
                <Input
                  value={recipientQuery}
                  onChange={(e) => setRecipientQuery(e.target.value)}
                  placeholder="Search user by phone, name, or email…"
                />
                {recipientResults.length > 0 ? (
                  <div className="max-h-32 space-y-1 overflow-y-auto rounded border border-border p-1.5">
                    {recipientResults.map((u) => {
                      const added = compose.selectedUsers.some((s) => s.id === u.id)
                      return (
                        <button
                          key={u.id}
                          type="button"
                          disabled={added}
                          onClick={() =>
                            setCompose((s) => ({
                              ...s,
                              selectedUsers: [...s.selectedUsers, u],
                            }))
                          }
                          className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs hover:bg-accent disabled:opacity-50"
                        >
                          <span>
                            {u.name} ({u.phone})
                          </span>
                          <Badge variant="outline">{u.role}</Badge>
                        </button>
                      )
                    })}
                  </div>
                ) : null}
                {compose.selectedUsers.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {compose.selectedUsers.map((u) => (
                      <Badge key={u.id} variant="info" className="gap-1">
                        {u.name}
                        <button
                          type="button"
                          onClick={() =>
                            setCompose((s) => ({
                              ...s,
                              selectedUsers: s.selectedUsers.filter((x) => x.id !== u.id),
                            }))
                          }
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Allowlisted Deep Link & Optional Schedule (IST) */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Deep Link Screen (optional)</label>
              <Select
                value={compose.deep_link || 'none'}
                onValueChange={(v) =>
                  setCompose((s) => ({ ...s, deep_link: v === 'none' ? '' : v }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Default (Notifications Inbox)</SelectItem>
                  {(meta?.deep_links ?? ['home', 'notifications', 'bookings', 'wallet', 'support', 'offers']).map(
                    (dl) => (
                      <SelectItem key={dl} value={dl}>
                        {dl}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="flex items-center gap-1 text-xs font-medium text-foreground">
                <CalendarClock className="h-3.5 w-3.5" />
                Schedule (IST, optional)
              </label>
              <Input
                type="datetime-local"
                value={compose.scheduled_at}
                onChange={(e) => setCompose((s) => ({ ...s, scheduled_at: e.target.value }))}
              />
            </div>
          </div>

          {/* Mobile Notification Preview */}
          <div className="rounded-lg border border-dashed border-border bg-muted/40 p-3">
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Notification Preview
            </p>
            <p className="text-xs font-semibold text-foreground">
              {compose.title.trim() || 'Notification Title'}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {compose.message.trim() || 'Your notification message preview appears here.'}
            </p>
          </div>

          {preview?.requires_confirmation ? (
            <label className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
              <input
                type="checkbox"
                checked={largeConfirmChecked}
                onChange={(e) => setLargeConfirmChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm broadcasting this notification to{' '}
                <strong>{preview.recipient_count.toLocaleString('en-IN')}</strong> recipients.
              </span>
            </label>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setComposeOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void openSendConfirm()}
              disabled={submitting || Boolean(preview?.requires_confirmation && !largeConfirmChecked)}
            >
              <Send className="h-3.5 w-3.5" />
              Review &amp; Send
            </Button>
          </div>
        </div>
      </SidePanel>

      {/* Send Confirmation Dialog */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm Notification Campaign"
        description={`Persist and queue "${compose.title.trim()}" for ${preview?.recipient_count ?? 0} eligible recipient(s) via ${compose.channels.join(' + ')}?`}
        confirmLabel={submitting ? 'Sending…' : 'Confirm & Send'}
        onConfirm={() => void handleConfirmSend()}
        loading={submitting}
      />

      {/* Campaign Detail & Delivery Stats Drawer */}
      <SidePanel
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={selectedCampaign ? `${selectedCampaign.campaign_code} — ${selectedCampaign.title}` : 'Campaign Details'}
        width={560}
      >
        {detailLoading && !selectedCampaign?.stats ? (
          <p className="text-xs text-muted-foreground">Loading campaign delivery metrics…</p>
        ) : selectedCampaign ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="font-medium text-foreground">{selectedCampaign.message}</p>
              <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                <span>Audience: {audienceLabel(selectedCampaign.audience_filter)}</span>
                <span>·</span>
                <span>Channels: {(selectedCampaign.channels ?? []).join(', ')}</span>
                {selectedCampaign.scheduled_at ? (
                  <>
                    <span>·</span>
                    <span>Scheduled: {formatIstTimestamp(selectedCampaign.scheduled_at)}</span>
                  </>
                ) : null}
              </div>
            </div>

            {selectedCampaign.stats ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="rounded-lg border border-border p-2.5">
                  <p className="text-[11px] text-muted-foreground">Target Users</p>
                  <p className="font-mono text-sm font-semibold">
                    {selectedCampaign.stats.recipient_count}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-2.5">
                  <p className="text-[11px] text-muted-foreground">Inbox Available</p>
                  <p className="font-mono text-sm font-semibold">
                    {selectedCampaign.stats.inbox_available}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-2.5">
                  <p className="text-[11px] text-muted-foreground">Push Accepted (Provider)</p>
                  <p className="flex items-center gap-1 font-mono text-sm font-semibold text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {selectedCampaign.stats.push_accepted}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-2.5">
                  <p className="text-[11px] text-muted-foreground">Push Failed</p>
                  <p className="flex items-center gap-1 font-mono text-sm font-semibold text-destructive">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {selectedCampaign.stats.push_failed}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-2.5">
                  <p className="text-[11px] text-muted-foreground">Skipped (No Device)</p>
                  <p className="font-mono text-sm font-semibold">
                    {selectedCampaign.stats.skipped_no_device}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-2.5">
                  <p className="text-[11px] text-muted-foreground">Read by Recipients</p>
                  <p className="font-mono text-sm font-semibold">
                    {selectedCampaign.stats.read_count}
                  </p>
                </div>
              </div>
            ) : null}

            {selectedCampaign.failed_deliveries && selectedCampaign.failed_deliveries.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-foreground">Failed Delivery Attempts</p>
                <div className="max-h-48 space-y-1.5 overflow-y-auto">
                  {selectedCampaign.failed_deliveries.map((f) => (
                    <div
                      key={f.id}
                      className="rounded border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span>
                          {f.recipient_phone} ({f.recipient_role}) · {f.provider}/{f.platform}
                        </span>
                        <Badge variant="outline">{f.error_code || f.status}</Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {f.error_message || 'Delivery failed'} (attempts: {f.attempt_count})
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              {meta?.permissions?.can_retry &&
              (selectedCampaign.status === 'scheduled' || selectedCampaign.status === 'queued') ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={actionBusy}
                  onClick={() => void handleCancelCampaign(selectedCampaign.id)}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancel Campaign
                </Button>
              ) : null}
              {meta?.permissions?.can_retry &&
              (selectedCampaign.status === 'partial_failed' || selectedCampaign.status === 'failed') ? (
                <Button
                  size="sm"
                  disabled={actionBusy}
                  onClick={() => void handleRetryCampaign(selectedCampaign.id)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Temporary Failures
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </SidePanel>
    </div>
  )
}
