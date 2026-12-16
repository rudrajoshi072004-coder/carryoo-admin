import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Eye, Package } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { SidePanel } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAsyncData } from '@/hooks/useAsyncData'
import { listAllBookings } from '@/api/services/bookings'
import { listVehicleCategories } from '@/api/services/vehicleCategories'
import type { Booking } from '@/api/types'
import { exportCsv, paginate } from '@/lib/utils'
import { useAdminLanguage } from '@/i18n/LanguageContext'

const PAGE_SIZE = 12

const STATUS_FILTERS = [
  'All Status',
  'searching_driver',
  'driver_assigned',
  'driver_accepted',
  'in_transit',
  'payment_pending',
  'completed',
  'cancelled_by_customer',
  'cancelled_by_driver',
  'cancelled_by_admin',
  'refunded',
  'failed',
] as const

function isMissedBooking(state: string) {
  const normalized = state.toLowerCase()
  return normalized === 'failed' || normalized.includes('no_driver') || normalized.includes('missed')
}

function formatFare(amount?: string) {
  const n = Number.parseFloat(amount ?? '0')
  if (!Number.isFinite(n) || n <= 0) return '—'
  return `₹${Math.round(n).toLocaleString('en-IN')}`
}

function formatState(state: string) {
  if (isMissedBooking(state)) return 'Missed'
  return state.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function initialStatusFilter(params: URLSearchParams): (typeof STATUS_FILTERS)[number] {
  const raw = params.get('status')
  if (raw === 'searching') return 'searching_driver'
  if (raw === 'assigned') return 'driver_assigned'
  if (raw === 'missed' || raw === 'failed') return 'failed'
  if (raw && STATUS_FILTERS.includes(raw as (typeof STATUS_FILTERS)[number])) {
    return raw as (typeof STATUS_FILTERS)[number]
  }
  return 'All Status'
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

function paymentStatusLabel(order: Booking): { label: string; tone: string } {
  const summary = order.payment_summary
  if (summary) {
    switch (summary.settlement_status) {
      case 'paid':
        return { label: 'Paid', tone: 'completed' }
      case 'partially_paid':
        return { label: 'Partially Paid', tone: 'pending' }
      case 'pending_payment':
        return { label: 'Payment Pending', tone: 'payment_pending' }
      case 'cod_collected':
        return { label: 'COD Collected', tone: 'completed' }
      case 'cod_pending':
        return { label: 'COD Pending', tone: 'pending' }
      case 'failed':
        return { label: 'Failed', tone: 'failed' }
      case 'refunded':
        return { label: 'Refunded', tone: 'outline' }
      case 'partially_refunded':
        return { label: 'Partially Refunded', tone: 'outline' }
    }
  }
  const st = order.state.toLowerCase()
  if (st === 'payment_pending') return { label: 'Payment Pending', tone: 'payment_pending' }
  return { label: 'Unavailable', tone: 'outline' }
}

async function fetchOrdersData() {
  const [bookings, categories] = await Promise.all([
    listAllBookings(),
    listVehicleCategories(),
  ])
  const categoryNames = new Map(categories.map((c) => [c.id, c.name]))
  return { bookings, categoryNames }
}

export default function Orders() {
  const { t } = useAdminLanguage()
  const [params] = useSearchParams()
  const { data, loading, error, refetch } = useAsyncData(fetchOrdersData, [])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>(() =>
    initialStatusFilter(params),
  )
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Booking | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const filtered = useMemo(() => {
    const list = data?.bookings ?? []
    const q = search.trim().toLowerCase()
    return list.filter((order) => {
      const matchesSearch =
        !q ||
        order.id.toLowerCase().includes(q) ||
        order.customer_phone?.toLowerCase().includes(q) ||
        order.pickup_address_text.toLowerCase().includes(q) ||
        order.drop_address_text.toLowerCase().includes(q)
      const matchesStatus =
        statusFilter === 'All Status' ||
        (statusFilter === 'failed' && isMissedBooking(order.state)) ||
        order.state === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [data, search, statusFilter])

  const paginated = useMemo(() => paginate(filtered, page, PAGE_SIZE), [filtered, page])

  const openOrder = (order: Booking) => {
    setSelected(order)
    setDrawerOpen(true)
  }

  const handleExport = () => {
    exportCsv(
      'carryoo-bookings.csv',
      ['ID', 'Customer phone', 'Pickup', 'Drop', 'Fare', 'State', 'Created'],
      filtered.map((o) => [
        o.id,
        o.customer_phone ?? '',
        o.pickup_address_text,
        o.drop_address_text,
        o.final_fare ?? o.estimated_fare ?? '',
        o.state,
        o.created_at,
      ]),
    )
  }

  const columns: DataTableColumn<Booking>[] = useMemo(
    () => [
      {
        key: 'booking',
        header: 'Booking',
        render: (order) => (
          <div>
            <div className="font-mono text-xs font-medium text-foreground">
              {order.id.slice(0, 8)}…
            </div>
            <div className="text-[11px] text-muted-foreground">{order.booking_type}</div>
          </div>
        ),
      },
      {
        key: 'customer',
        header: 'Customer',
        render: (order) => (
          <div className="text-xs whitespace-nowrap">
            <div className="font-medium text-foreground">{order.customer_phone ?? '—'}</div>
            {order.driver_summary?.name ? (
              <div className="text-[11px] text-muted-foreground">
                Driver: {order.driver_summary.name}
              </div>
            ) : null}
          </div>
        ),
      },
      {
        key: 'route',
        header: 'Pickup & Drop',
        render: (order) => (
          <div className="max-w-[260px] space-y-0.5 text-xs">
            <p className="truncate font-medium text-foreground" title={order.pickup_address_text}>
              {order.pickup_address_text}
            </p>
            <p className="truncate text-muted-foreground" title={order.drop_address_text}>
              → {order.drop_address_text}
            </p>
          </div>
        ),
      },
      {
        key: 'vehicle',
        header: 'Vehicle',
        render: (order) => (
          <span className="text-xs whitespace-nowrap">
            {order.vehicle_category ? data?.categoryNames.get(order.vehicle_category) ?? '—' : '—'}
          </span>
        ),
      },
      {
        key: 'fare',
        header: 'Fare',
        align: 'right',
        render: (order) => (
          <span className="font-mono text-xs font-medium tabular-nums whitespace-nowrap">
            {formatFare(order.final_fare ?? order.estimated_fare)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Booking Status',
        render: (order) => (
          <StatusBadge
            status={formatState(order.state)}
            tone={
              isMissedBooking(order.state)
                ? 'failed'
                : order.state.includes('cancel')
                  ? 'cancelled'
                  : order.state
            }
          />
        ),
      },
      {
        key: 'payment',
        header: 'Payment',
        render: (order) => {
          const p = paymentStatusLabel(order)
          return <StatusBadge status={p.label} tone={p.tone} />
        },
      },
      {
        key: 'created',
        header: 'Created',
        render: (order) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatDate(order.created_at)}
          </span>
        ),
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
        render: (order) => (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            aria-label={`View booking ${order.id}`}
            onClick={(e) => {
              e.stopPropagation()
              openOrder(order)
            }}
          >
            <Eye className="h-4 w-4" />
          </Button>
        ),
      },
    ],
    [data],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('pages.orders.title')}
        subtitle={t('pages.orders.subtitle')}
        crumbs={[{ label: t('dashboard'), to: '/' }, { label: t('orders') }]}
        actions={
          <Button variant="outline" size="sm" onClick={handleExport} disabled={filtered.length === 0}>
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>
        }
      />

      <TableToolbar>
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v)
            setPage(1)
          }}
          placeholder="Search ID, phone, address…"
          ariaLabel="Search bookings"
        />
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v as typeof statusFilter)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[200px]" aria-label="Filter by booking status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((s) => (
              <SelectItem key={s} value={s}>
                {s === 'All Status' ? s : formatState(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableToolbar>

      <DataTable
        data={paginated.items}
        columns={columns}
        getRowKey={(o) => o.id}
        loading={loading}
        error={error}
        onRetry={refetch}
        onRowClick={openOrder}
        emptyTitle="No bookings found"
        emptyDescription="Try adjusting filters or search terms."
        emptyAction={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSearch('')
              setStatusFilter('All Status')
              setPage(1)
            }}
          >
            <Package className="h-3.5 w-3.5" />
            Clear filters
          </Button>
        }
        pagination={{
          page: paginated.page,
          totalPages: paginated.totalPages,
          total: paginated.total,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
      />

      <SidePanel
        open={drawerOpen}
        title="Booking details"
        onClose={() => setDrawerOpen(false)}
        width={540}
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-xs text-muted-foreground">{selected.id}</p>
              <div className="flex items-center gap-1.5">
                <StatusBadge
                  status={formatState(selected.state)}
                  tone={
                    isMissedBooking(selected.state)
                      ? 'failed'
                      : selected.state.includes('cancel')
                        ? 'cancelled'
                        : selected.state
                  }
                />
                <StatusBadge
                  status={paymentStatusLabel(selected).label}
                  tone={paymentStatusLabel(selected).tone}
                />
              </div>
            </div>

            <Tabs defaultValue="summary">
              <TabsList className="w-full justify-start">
                <TabsTrigger value="summary">Summary</TabsTrigger>
                <TabsTrigger value="fare">Fare & Proof</TabsTrigger>
                {selected.notes ? <TabsTrigger value="notes">Notes</TabsTrigger> : null}
              </TabsList>

              <TabsContent value="summary" className="space-y-4">
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-card p-4">
                  <div>
                    <p className="text-[11px] text-muted-foreground">Customer</p>
                    <p className="mt-0.5 text-sm font-medium">{selected.customer_phone ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Driver</p>
                    <p className="mt-0.5 text-sm font-medium">
                      {selected.driver_summary?.name ?? selected.driver_summary?.phone ?? 'Unassigned'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Vehicle</p>
                    <p className="mt-0.5 text-sm font-medium">
                      {selected.vehicle_category ? data?.categoryNames.get(selected.vehicle_category) : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Created</p>
                    <p className="mt-0.5 text-xs font-medium">{formatDate(selected.created_at)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Distance</p>
                    <p className="mt-0.5 text-sm font-medium">
                      {selected.estimated_distance_km ?? '—'} km
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Duration</p>
                    <p className="mt-0.5 text-sm font-medium">
                      {selected.estimated_duration_min ?? '—'} min
                    </p>
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Pickup
                    </p>
                    <p className="mt-1 text-sm text-foreground">{selected.pickup_address_text}</p>
                  </div>
                  <div className="border-t border-border pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Drop
                    </p>
                    <p className="mt-1 text-sm text-foreground">{selected.drop_address_text}</p>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="fare" className="space-y-4">
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-card p-4">
                  <div>
                    <p className="text-[11px] text-muted-foreground">Estimated fare</p>
                    <p className="mt-0.5 font-mono text-base font-bold tabular-nums">
                      {formatFare(selected.estimated_fare)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Final fare</p>
                    <p className="mt-0.5 font-mono text-base font-bold tabular-nums">
                      {formatFare(selected.final_fare)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Payment status</p>
                    <div className="mt-1">
                      <StatusBadge
                        status={paymentStatusLabel(selected).label}
                        tone={paymentStatusLabel(selected).tone}
                      />
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Payment method</p>
                    <p className="mt-0.5 text-sm font-medium uppercase">
                      {selected.payment_summary?.method ?? '—'}
                    </p>
                  </div>
                  {selected.payment_summary?.provider_ref ? (
                    <div className="col-span-2">
                      <p className="text-[11px] text-muted-foreground">Provider reference</p>
                      <p className="mt-0.5 font-mono text-xs text-foreground">
                        {selected.payment_summary.provider_ref}
                      </p>
                    </div>
                  ) : null}
                </div>
                {selected.cancellation_reason ? (
                  <div className="rounded-xl border border-destructive/30 bg-[var(--status-danger-bg)] p-4">
                    <p className="text-xs font-semibold text-destructive">Cancellation reason</p>
                    <p className="mt-1 text-xs text-foreground">{selected.cancellation_reason}</p>
                  </div>
                ) : null}
              </TabsContent>

              {selected.notes ? (
                <TabsContent value="notes">
                  <div className="rounded-xl border border-border bg-card p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Notes
                    </p>
                    <p className="mt-1.5 text-sm text-foreground">{selected.notes}</p>
                  </div>
                </TabsContent>
              ) : null}
            </Tabs>
          </div>
        ) : null}
      </SidePanel>
    </div>
  )
}
