import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  Clock,
  Download,
  IndianRupee,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { SidePanel } from '@/components/ConfirmDialog'
import { StatCard } from '@/components/dashboard/StatCard'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/context/AuthContext'
import { useAdminLanguage } from '@/i18n/LanguageContext'
import { useAsyncData } from '@/hooks/useAsyncData'
import { exportCsv, formatINR, formatINRCompact } from '@/lib/utils'
import { listPayments, type PaymentApiRecord } from '@/api/services/ops'

const PAGE_SIZE = 20

const STATUS_FILTERS = ['All Status', 'success', 'pending', 'failed'] as const
const METHOD_FILTERS = ['All Methods', 'upi', 'card', 'cash', 'wallet'] as const

function formatDateTime(iso?: string) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function statusLabel(raw: string): { label: string; tone: string } {
  switch (raw.toLowerCase()) {
    case 'success':
      return { label: 'Success', tone: 'completed' }
    case 'pending':
      return { label: 'Pending', tone: 'pending' }
    case 'failed':
      return { label: 'Failed', tone: 'failed' }
    default:
      return { label: raw || 'Unknown', tone: 'outline' }
  }
}

export default function Payments() {
  const { t } = useAdminLanguage()
  const { hasPermission } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('All Status')
  const [methodFilter, setMethodFilter] = useState<(typeof METHOD_FILTERS)[number]>('All Methods')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<PaymentApiRecord | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)

  const { data, loading, error, refetch } = useAsyncData(
    () =>
      listPayments({
        page,
        page_size: PAGE_SIZE,
        status: statusFilter !== 'All Status' ? statusFilter : undefined,
        method: methodFilter !== 'All Methods' ? methodFilter : undefined,
        search: search.trim() || undefined,
      }),
    [page, statusFilter, methodFilter, search],
  )

  const rows = useMemo(() => data?.results ?? [], [data])
  const totalCount = data?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  const kpis = useMemo(() => {
    let collected = 0
    let pendingAmount = 0
    let failedCount = 0
    let refunded = 0
    for (const p of rows) {
      const amt = Number.parseFloat(String(p.amount ?? '0')) || 0
      const refAmt = Number.parseFloat(String(p.refunded_amount ?? '0')) || 0
      if (p.status === 'success') collected += amt
      else if (p.status === 'pending') pendingAmount += amt
      else if (p.status === 'failed') failedCount += 1
      refunded += refAmt
    }
    return { collected, pendingAmount, failedCount, refunded }
  }, [rows])

  const openPayment = (row: PaymentApiRecord) => {
    setSelected(row)
    setPanelOpen(true)
  }

  const handleExport = () => {
    exportCsv(
      'carryoo-payments.csv',
      [
        'Payment ID',
        'Booking Ref',
        'Customer',
        'Method',
        'Provider',
        'Amount',
        'Status',
        'Provider Ref',
        'Refunded Amount',
        'Created At',
      ],
      rows.map((row) => [
        row.id,
        row.booking_reference,
        row.customer_name || row.customer_phone || row.customer,
        row.method,
        row.provider,
        row.amount,
        row.status,
        row.transaction_ref,
        row.refunded_amount ?? '0.00',
        row.created_at,
      ]),
    )
    toast.success('Export complete', { description: `${rows.length} payment records exported` })
  }

  const clearFilters = () => {
    setSearch('')
    setStatusFilter('All Status')
    setMethodFilter('All Methods')
    setPage(1)
  }

  const columns: DataTableColumn<PaymentApiRecord>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'Payment ID',
        render: (row) => (
          <span className="font-mono text-xs font-medium text-primary whitespace-nowrap">
            {row.id.slice(0, 8).toUpperCase()}
          </span>
        ),
      },
      {
        key: 'booking',
        header: 'Booking',
        render: (row) => (
          <span className="font-mono text-xs font-medium text-foreground whitespace-nowrap">
            {row.booking_reference}
          </span>
        ),
      },
      {
        key: 'customer',
        header: 'Customer',
        render: (row) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {row.customer_name || row.customer_phone || '—'}
            </p>
            {row.customer_name && row.customer_phone ? (
              <p className="text-xs text-muted-foreground">{row.customer_phone}</p>
            ) : null}
          </div>
        ),
      },
      {
        key: 'method',
        header: 'Method / Provider',
        render: (row) => (
          <div className="whitespace-nowrap">
            <span className="text-xs font-semibold uppercase text-foreground">{row.method}</span>
            <span className="ml-1.5 text-xs text-muted-foreground">· {row.provider}</span>
          </div>
        ),
      },
      {
        key: 'amount',
        header: 'Amount',
        align: 'right',
        render: (row) => (
          <span className="font-mono font-semibold tabular-nums whitespace-nowrap">
            {formatINR(Number.parseFloat(String(row.amount ?? '0')) || 0)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) => {
          const st = statusLabel(row.status)
          return <StatusBadge status={st.label} tone={st.tone} />
        },
      },
      {
        key: 'ref',
        header: 'Provider Ref',
        render: (row) => (
          <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
            {row.transaction_ref || '—'}
          </span>
        ),
      },
      {
        key: 'refund',
        header: 'Refund',
        render: (row) => {
          const refunded = Number.parseFloat(String(row.refunded_amount ?? '0')) || 0
          if (refunded <= 0 && !row.refund_status) {
            return <span className="text-xs text-muted-foreground">—</span>
          }
          return (
            <span className="text-xs font-medium text-foreground whitespace-nowrap">
              {formatINR(refunded)} {row.refund_status ? `(${row.refund_status})` : ''}
            </span>
          )
        },
      },
      {
        key: 'date',
        header: 'Date',
        render: (row) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatDateTime(row.created_at)}
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('payments.title')}
        subtitle={t('payments.subtitle')}
        crumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Finance' },
          { label: 'Payments' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            {hasPermission('payouts.view') ? (
              <Button variant="outline" size="sm" onClick={() => navigate('/wallet')}>
                Manage Driver Payouts
              </Button>
            ) : null}
            <Button variant="outline" size="sm" onClick={handleExport} disabled={rows.length === 0}>
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
          </div>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Payment KPIs">
        <StatCard
          title="Collected (Page)"
          value={formatINRCompact(kpis.collected)}
          icon={CheckCircle2}
          accent="#22c55e"
        />
        <StatCard
          title="Pending (Page)"
          value={formatINRCompact(kpis.pendingAmount)}
          icon={Clock}
          accent="#f59e0b"
        />
        <StatCard
          title="Failed Payments (Page)"
          value={String(kpis.failedCount)}
          icon={XCircle}
          accent="#ef4444"
        />
        <StatCard
          title="Refunded (Page)"
          value={formatINRCompact(kpis.refunded)}
          icon={RotateCcw}
          accent="#0284c7"
        />
      </section>

      <TableToolbar>
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v)
            setPage(1)
          }}
          placeholder="Search provider ref, booking ID, customer phone…"
          ariaLabel="Search payments"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v as (typeof STATUS_FILTERS)[number])
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[150px]" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s === 'All Status' ? s : s.toUpperCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={methodFilter}
            onValueChange={(v) => {
              setMethodFilter(v as (typeof METHOD_FILTERS)[number])
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[150px]" aria-label="Filter by method">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {METHOD_FILTERS.map((m) => (
                <SelectItem key={m} value={m}>
                  {m === 'All Methods' ? m : m.toUpperCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </TableToolbar>

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        error={error}
        onRetry={refetch}
        getRowKey={(row) => row.id}
        onRowClick={openPayment}
        emptyTitle="No payment records match"
        emptyDescription="Try clearing search or filter criteria."
        emptyAction={
          <Button variant="outline" size="sm" onClick={clearFilters}>
            Reset filters
          </Button>
        }
        pagination={{
          page,
          totalPages,
          total: totalCount,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
      />

      <SidePanel
        open={panelOpen}
        title={selected ? `Payment ${selected.id.slice(0, 8).toUpperCase()}` : 'Payment'}
        onClose={() => setPanelOpen(false)}
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex flex-col gap-1 rounded-xl border border-border bg-muted/40 p-4">
              <span className="text-xs font-medium text-muted-foreground">Payment Amount</span>
              <span className="flex items-center gap-1 text-2xl font-bold tabular-nums text-foreground">
                <IndianRupee className="h-5 w-5 text-muted-foreground" />
                {formatINR(Number.parseFloat(String(selected.amount ?? '0')) || 0).replace('₹', '')}
              </span>
            </div>

            <dl className="divide-y divide-border rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Booking Reference</dt>
                <dd className="font-mono text-xs font-medium text-foreground">
                  {selected.booking_reference}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Customer</dt>
                <dd className="font-medium text-foreground">
                  {selected.customer_name || selected.customer_phone || '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Method</dt>
                <dd className="font-medium uppercase text-foreground">{selected.method}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Provider</dt>
                <dd className="font-medium capitalize text-foreground">{selected.provider}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <StatusBadge
                    status={statusLabel(selected.status).label}
                    tone={statusLabel(selected.status).tone}
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Provider Reference</dt>
                <dd className="font-mono text-xs text-foreground">
                  {selected.transaction_ref || '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Refunded Amount</dt>
                <dd className="font-mono text-xs text-foreground">
                  {formatINR(Number.parseFloat(String(selected.refunded_amount ?? '0')) || 0)}
                  {selected.refund_status ? ` (${selected.refund_status})` : ''}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Created At</dt>
                <dd className="text-xs text-foreground">{formatDateTime(selected.created_at)}</dd>
              </div>
            </dl>

            <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              Customer payments are reconciled exclusively via authorized provider webhooks.
            </p>
          </div>
        ) : null}
      </SidePanel>
    </div>
  )
}
