import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, Clock, RefreshCw, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog, SidePanel } from '@/components/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { UserBlockPanel } from '@/components/UserBlockPanel'
import { formatRemainingDuration } from '@/components/userBlockDuration'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  fetchPortalFlaggedCustomers,
  fetchPortalSuspensionEscalations,
  fetchPortalSuspensions,
  fetchPortalUserBlockStatus,
  reviewPortalFlaggedCustomer,
  searchPortalUsers,
  type FlaggedCustomerRow,
  type PortalBlockStatus,
  type PortalSuspensionEscalation,
  type PortalUserSuspension,
} from '@/api/services/portal'
import { paginate } from '@/lib/utils'

const PAGE_SIZE = 8

const RULES = [
  { id: 'all', label: 'All rules' },
  { id: 'cust_cancel_3_in_24h', label: '3 cancellations in 24 hours' },
  { id: 'cust_cancel_5_in_7d', label: '5 cancellations in 7 days' },
  { id: 'cust_cancel_high_rate_50pct', label: 'Cancellation rate above 50%' },
] as const

function formatWhen(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

function severityTone(severity: string) {
  if (severity === 'high') return 'failed'
  if (severity === 'review') return 'info'
  return 'warning'
}

export default function Abuse() {
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<'flags' | 'suspensions'>('flags')
  const [rows, setRows] = useState<FlaggedCustomerRow[]>([])
  const [overview, setOverview] = useState({
    active: 0,
    high: 0,
    review: 0,
    blocked: 0,
    suspended: 0,
    pendingEscalations: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('active')
  const [severity, setSeverity] = useState('all')
  const [rule, setRule] = useState('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<FlaggedCustomerRow | null>(null)
  const [blockStatus, setBlockStatus] = useState<PortalBlockStatus | null>(null)
  const [blockState, setBlockState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [action, setAction] = useState<'review' | 'resolve' | 'dismiss' | null>(null)

  const [suspensionStatusFilter, setSuspensionStatusFilter] = useState('active')
  const [suspensionSearch, setSuspensionSearch] = useState('')
  const [suspensions, setSuspensions] = useState<PortalUserSuspension[]>([])
  const [escalations, setEscalations] = useState<PortalSuspensionEscalation[]>([])
  const [suspLoading, setSuspLoading] = useState(false)
  const [selectedModerationUser, setSelectedModerationUser] = useState<{
    userId: string
    name: string
    phone: string
    role: string
    city: string
  } | null>(null)

  const loadSuspensions = useCallback(async () => {
    setSuspLoading(true)
    try {
      const [suspRes, escRes] = await Promise.all([
        fetchPortalSuspensions({
          status: suspensionStatusFilter,
          search: suspensionSearch || undefined,
        }),
        fetchPortalSuspensionEscalations({ status: 'pending' }),
      ])
      setSuspensions(suspRes.results)
      setEscalations(escRes)
    } catch {
      setSuspensions([])
      setEscalations([])
    } finally {
      setSuspLoading(false)
    }
  }, [suspensionStatusFilter, suspensionSearch])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [list, active, high, review, blocked, activeSusp, pendingEsc] = await Promise.all([
        fetchPortalFlaggedCustomers(status, { severity, search }),
        fetchPortalFlaggedCustomers('active'),
        fetchPortalFlaggedCustomers('active', { severity: 'high' }),
        fetchPortalFlaggedCustomers('active', { severity: 'review' }),
        searchPortalUsers('', true),
        fetchPortalSuspensions({ status: 'active' }).catch(() => ({ results: [] })),
        fetchPortalSuspensionEscalations({ status: 'pending' }).catch(() => []),
      ])
      setRows(list)
      setOverview({
        active: active.length,
        high: high.length,
        review: review.length,
        blocked: blocked.length,
        suspended: activeSusp.results.length,
        pendingEscalations: pendingEsc.length,
      })
    } catch {
      setError('Could not load abuse flags.')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [status, severity, search])

  useEffect(() => {
    void loadSuspensions()
  }, [loadSuspensions])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, search ? 250 : 0)
    return () => window.clearTimeout(timer)
  }, [load, search])

  useEffect(() => {
    if (!selected) {
      setBlockStatus(null)
      setBlockState('idle')
      return
    }
    let cancelled = false
    setBlockState('loading')
    fetchPortalUserBlockStatus(selected.customer_id)
      .then((nextStatus) => {
        if (!cancelled) {
          setBlockStatus(nextStatus)
          setBlockState('ready')
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBlockStatus(null)
          setBlockState('error')
        }
      })
    return () => {
      cancelled = true
    }
  }, [selected])

  const filtered = useMemo(
    () => rows.filter((row) => rule === 'all' || row.rule_identifier === rule),
    [rows, rule],
  )
  const paged = useMemo(() => paginate(filtered, page, PAGE_SIZE), [filtered, page])

  useEffect(() => {
    setPage(1)
  }, [status, severity, search, rule])

  async function confirmAction(notes?: string) {
    if (!selected || !action) return
    const result = await reviewPortalFlaggedCustomer(selected.flag_id, action, notes || '')
    setAction(null)
    if (!result.success) {
      toast.error('Update failed', { description: 'The flag could not be updated.' })
      return
    }
    toast.success('Flag updated', { description: `${selected.customer_name} marked ${action}.` })
    setSelected(null)
    void load()
  }

  const columns: DataTableColumn<FlaggedCustomerRow>[] = useMemo(
    () => [
      {
        key: 'customer',
        header: 'Customer',
        render: (row) => (
          <span className="text-xs font-medium text-foreground">{row.customer_name}</span>
        ),
      },
      {
        key: 'phone',
        header: 'Phone',
        render: (row) => <span className="text-xs whitespace-nowrap">{row.customer_phone}</span>,
      },
      {
        key: 'rule',
        header: 'Rule',
        render: (row) => (
          <span className="text-xs text-muted-foreground">
            {row.rule_label || row.rule_identifier}
          </span>
        ),
      },
      {
        key: 'severity',
        header: 'Severity',
        render: (row) => <StatusBadge status={row.severity} tone={severityTone(row.severity)} />,
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) => <StatusBadge status={row.status} tone={row.status} />,
      },
      {
        key: 'cancellations',
        header: 'Cancellations',
        render: (row) => (
          <span className="font-mono text-xs tabular-nums text-muted-foreground whitespace-nowrap">
            {row.cancellations_24h} (24h) · {row.cancellations_7d} (7d) · {row.cancellation_rate}%
          </span>
        ),
      },
      {
        key: 'created',
        header: 'Created',
        render: (row) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatWhen(row.created_at)}
          </span>
        ),
      },
    ],
    [],
  )

  const suspensionColumns: DataTableColumn<PortalUserSuspension>[] = useMemo(
    () => [
      {
        key: 'user',
        header: 'Account',
        render: (row) => (
          <div>
            <p className="text-xs font-medium text-foreground">{row.user?.name || 'User'}</p>
            <p className="text-[11px] text-muted-foreground">
              {row.user?.phone} · {row.user?.role}
            </p>
          </div>
        ),
      },
      {
        key: 'category',
        header: 'Category',
        render: (row) => <span className="text-xs text-foreground">{row.category_label}</span>,
      },
      {
        key: 'type',
        header: 'Type',
        render: (row) => (
          <StatusBadge
            status={row.suspension_type === 'extended' ? 'Extended' : '24h Temp'}
            tone={row.suspension_type === 'extended' ? 'in_transit' : 'warning'}
          />
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) => (
          <StatusBadge
            status={row.status}
            tone={row.status === 'active' ? 'warning' : row.status === 'lifted' ? 'active' : 'inactive'}
          />
        ),
      },
      {
        key: 'remaining',
        header: 'Expires / Window',
        render: (row) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {row.status === 'active' ? formatRemainingDuration(row.expires_at) : formatWhen(row.expires_at)}
          </span>
        ),
      },
      {
        key: 'escalation',
        header: 'Escalation',
        render: (row) =>
          row.pending_escalation ? (
            <StatusBadge status={`Pending +${row.pending_escalation.requested_additional_hours}h`} tone="in_transit" />
          ) : (
            <span className="text-[11px] text-muted-foreground">—</span>
          ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Abuse & moderation"
        subtitle="Review cancellation flags, time-limited suspensions, Admin escalations, and permanent blocks."
        crumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Abuse' }]}
        actions={
          <Button size="sm" variant="outline" onClick={() => navigate('/action-history')}>
            Action history
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        {[
          ['Active flags', overview.active],
          ['High severity', overview.high],
          ['Needs review', overview.review],
          ['Temp suspended', overview.suspended],
          ['Pending escalations', overview.pendingEscalations],
          ['Blocked users', overview.blocked],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="p-4 pt-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                {loading ? '—' : value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'flags' | 'suspensions')}>
        <TabsList>
          <TabsTrigger value="flags">Abuse Flags</TabsTrigger>
          <TabsTrigger value="suspensions">
            Suspensions & Escalations ({overview.suspended + overview.pendingEscalations})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="flags" className="space-y-4 mt-4">
          <TableToolbar
            actions={
              <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
            }
          >
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search by name or phone"
              ariaLabel="Search flagged customers"
            />
            <Select value={severity} onValueChange={setSeverity}>
              <SelectTrigger className="w-[150px]" aria-label="Filter by severity">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All severities</SelectItem>
                <SelectItem value="warning">Warning</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="review">Review</SelectItem>
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-[140px]" aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="reviewed">Reviewed</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="dismissed">Dismissed</SelectItem>
                <SelectItem value="all">All statuses</SelectItem>
              </SelectContent>
            </Select>
            <Select value={rule} onValueChange={setRule}>
              <SelectTrigger className="w-[210px]" aria-label="Filter by rule">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RULES.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </TableToolbar>

          <DataTable
            data={paged.items}
            columns={columns}
            getRowKey={(r) => r.flag_id}
            loading={loading}
            error={error}
            onRetry={() => void load()}
            onRowClick={(r) => setSelected(r)}
            emptyTitle="No flagged customers"
            emptyDescription="No abuse flags match these filters."
            emptyAction={<ShieldAlert className="h-4 w-4 text-muted-foreground" />}
            pagination={{
              page: paged.page,
              totalPages: paged.totalPages,
              total: paged.total,
              pageSize: PAGE_SIZE,
              onPageChange: setPage,
            }}
          />
        </TabsContent>

        <TabsContent value="suspensions" className="space-y-4 mt-4">
          {escalations.length > 0 ? (
            <Card>
              <CardContent className="p-4 pt-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <ArrowUpRight className="h-3.5 w-3.5" /> Pending Escalation Requests ({escalations.length})
                  </h3>
                </div>
                <div className="space-y-2">
                  {escalations.map((esc) => (
                    <div
                      key={esc.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-medium text-foreground">
                          {esc.user?.name || esc.user?.phone} ({esc.user?.role}) · +{esc.requested_additional_hours}h
                        </p>
                        <p className="text-muted-foreground">{esc.reason}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Requested by {esc.requested_by?.name || 'Ops'} ({esc.requested_by_role}) · {formatWhen(esc.created_at)}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        onClick={() =>
                          setSelectedModerationUser({
                            userId: esc.user_id,
                            name: esc.user?.name || esc.user?.phone || 'Account',
                            phone: esc.user?.phone || '',
                            role: esc.user?.role || '',
                            city: esc.suspension?.city_snapshot || '',
                          })
                        }
                      >
                        Review & Moderate
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}

          <TableToolbar
            actions={
              <Button size="sm" variant="outline" onClick={() => void loadSuspensions()} disabled={suspLoading}>
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
            }
          >
            <SearchInput
              value={suspensionSearch}
              onChange={setSuspensionSearch}
              placeholder="Search user, phone, or incident ref"
              ariaLabel="Search suspensions"
            />
            <Select value={suspensionStatusFilter} onValueChange={setSuspensionStatusFilter}>
              <SelectTrigger className="w-[150px]" aria-label="Filter suspension status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
                <SelectItem value="lifted">Lifted early</SelectItem>
                <SelectItem value="all">All statuses</SelectItem>
              </SelectContent>
            </Select>
          </TableToolbar>

          <DataTable
            data={suspensions}
            columns={suspensionColumns}
            getRowKey={(r) => r.id}
            loading={suspLoading}
            error={null}
            onRetry={() => void loadSuspensions()}
            onRowClick={(r) =>
              setSelectedModerationUser({
                userId: r.user_id,
                name: r.user?.name || r.user?.phone || 'Account',
                phone: r.user?.phone || '',
                role: r.user?.role || '',
                city: r.city_snapshot || '',
              })
            }
            emptyTitle="No temporary suspensions"
            emptyDescription="No suspensions match these filters."
            emptyAction={<Clock className="h-4 w-4 text-muted-foreground" />}
          />
        </TabsContent>
      </Tabs>

      <SidePanel
        open={Boolean(selectedModerationUser)}
        title={selectedModerationUser?.name || 'Account moderation'}
        onClose={() => setSelectedModerationUser(null)}
        width={560}
      >
        {selectedModerationUser ? (
          <div className="space-y-4 text-xs">
            <p className="text-sm font-medium text-foreground">
              {selectedModerationUser.phone} · {selectedModerationUser.role}
              {selectedModerationUser.city ? ` · ${selectedModerationUser.city}` : ''}
            </p>
            <UserBlockPanel
              userId={selectedModerationUser.userId}
              onChanged={() => {
                void loadSuspensions()
                void load()
              }}
            />
          </div>
        ) : null}
      </SidePanel>

      <SidePanel
        open={Boolean(selected)}
        title={selected?.customer_name || 'Flag'}
        onClose={() => setSelected(null)}
        width={560}
      >
        {selected ? (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selected.severity} tone={severityTone(selected.severity)} />
              <StatusBadge status={selected.status} tone={selected.status} />
            </div>
            <p className="text-sm font-medium text-foreground">
              {selected.customer_phone} · {selected.customer_city}
            </p>
            <p>
              <strong>Rule:</strong> {selected.rule_label || selected.rule_identifier}
            </p>
            <p>
              <strong>Review:</strong> {selected.status}
              {selected.reviewed_at ? ` · ${formatWhen(selected.reviewed_at)}` : ''}
              {selected.reviewed_by_phone ? ` · ${selected.reviewed_by_phone}` : ''}
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {[
                ['24h cancellations', selected.cancellations_24h],
                ['7d cancellations', selected.cancellations_7d],
                ['30d rate', `${selected.cancellation_rate}%`],
                ['Customer cancels', selected.customer_cancellations],
                ['Bookings', selected.total_bookings],
                ['Completed', selected.completed_bookings],
              ].map(([lbl, val]) => (
                <div key={String(lbl)} className="rounded-xl border border-border bg-card p-3">
                  <p className="text-[11px] text-muted-foreground">{lbl}</p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">{val}</p>
                </div>
              ))}
            </div>
            {selected.admin_notes ? (
              <p>
                <strong>Notes:</strong> {selected.admin_notes}
              </p>
            ) : null}
            <p className="rounded-xl border border-border bg-muted/40 p-3 text-muted-foreground">
              A customer warning is stored when this flag is first created. The warning message is shown in the customer app. This admin API does not return the warning text.
            </p>
            <p>
              <strong>Block status:</strong>{' '}
              {blockState === 'ready' && blockStatus
                ? blockStatus.is_blocked
                  ? `Blocked — ${blockStatus.block_reason || 'No reason'}`
                  : 'Not blocked'
                : blockState === 'error'
                  ? 'Unavailable'
                  : 'Loading…'}
            </p>
            {selected.status === 'active' ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setAction('review')}>
                  Mark reviewed
                </Button>
                <Button size="sm" onClick={() => setAction('resolve')}>
                  Resolve
                </Button>
                <Button size="sm" variant="outline" onClick={() => setAction('dismiss')}>
                  Dismiss
                </Button>
              </div>
            ) : null}
            <UserBlockPanel
              userId={selected.customer_id}
              onChanged={() => {
                void fetchPortalUserBlockStatus(selected.customer_id)
                  .then((nextStatus) => {
                    setBlockStatus(nextStatus)
                    setBlockState('ready')
                  })
                  .catch(() => {
                    setBlockStatus(null)
                    setBlockState('error')
                  })
                void load()
              }}
            />
          </div>
        ) : null}
      </SidePanel>

      <ConfirmDialog
        open={Boolean(action && selected)}
        title={
          action === 'dismiss'
            ? 'Dismiss flag'
            : action === 'resolve'
              ? 'Resolve flag'
              : 'Mark flag reviewed'
        }
        description={`This updates the abuse flag for ${selected?.customer_name || 'this customer'}.`}
        confirmLabel={
          action === 'dismiss' ? 'Dismiss' : action === 'resolve' ? 'Resolve' : 'Mark reviewed'
        }
        tone={action === 'dismiss' ? 'danger' : 'primary'}
        onConfirm={(notes) => void confirmAction(notes)}
        onClose={() => setAction(null)}
      />
    </div>
  )
}
