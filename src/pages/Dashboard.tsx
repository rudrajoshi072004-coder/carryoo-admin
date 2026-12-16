import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  Download,
  IndianRupee,
  MapPin,
  Package,
  Radio,
  RefreshCw,
  TimerOff,
  Truck,
  Users,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import DateRangeFilter from '@/components/DateRangeFilter'
import { PermissionBanner } from '@/components/PermissionBanner'
import { StatCard } from '@/components/dashboard/StatCard'
import { EmptyState, ErrorState } from '@/components/shared/EmptyState'
import { DashboardSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getApiErrorMessage } from '@/api/client'
import { useAuth } from '@/context/AuthContext'
import {
  dateRangeToAnalyticsParams,
  fetchDashboardOverview,
  type DashboardOverviewResponse,
} from '@/api/services/analytics'
import { useAdminLanguage } from '@/i18n/LanguageContext'
import { intlLocale } from '@/i18n/formatLocale'
import { formatINR } from '@/lib/utils'
import { downloadFullCarryooBackup } from '@/lib/fullBackup'
import { formatRangeLabel, rangeForPreset, type DateRange } from '@/lib/dateRange'

function formatIstRefreshed(iso: string | undefined): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export default function Dashboard() {
  const { user, assignedCities, isAdmin, hasPermission } = useAuth()
  const isCityManager = user?.role === 'city_manager'
  const canExportBackup = hasPermission('reports.export')
  const { t, locale } = useAdminLanguage()
  const [range, setRange] = useState<DateRange>(() => rangeForPreset('monthly'))
  const [selectedCity, setSelectedCity] = useState<string>('__all__')
  const [data, setData] = useState<DashboardOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [downloadingBackup, setDownloadingBackup] = useState(false)
  const requestEpochRef = useRef(0)

  const loadOverview = useCallback(async (selectedRange: DateRange, cityFilter: string) => {
    const epoch = ++requestEpochRef.current
    setLoading(true)
    setError(null)
    try {
      const params = dateRangeToAnalyticsParams(selectedRange)
      if (cityFilter !== '__all__') {
        params.city = cityFilter
      }
      const res = await fetchDashboardOverview(params)
      if (epoch === requestEpochRef.current) {
        setData(res)
      }
    } catch (err: unknown) {
      if (epoch !== requestEpochRef.current) return
      setError(getApiErrorMessage(err))
    } finally {
      if (epoch === requestEpochRef.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void loadOverview(range, selectedCity)
  }, [range, selectedCity, loadOverview])

  useEffect(() => {
    const id = window.setInterval(() => {
      void loadOverview(range, selectedCity)
    }, 60_000)
    return () => window.clearInterval(id)
  }, [range, selectedCity, loadOverview])

  const handleDownloadAll = async () => {
    if (downloadingBackup) return
    setDownloadingBackup(true)
    const toastId = toast.loading('Preparing backup…')
    try {
      const result = await downloadFullCarryooBackup()
      toast.success('Backup downloaded', {
        id: toastId,
        description: `${result.bookings} bookings, ${result.drivers} drivers, ${result.customers} customers`,
      })
    } catch (err: unknown) {
      toast.error('Backup failed', {
        id: toastId,
        description: getApiErrorMessage(err),
      })
    } finally {
      setDownloadingBackup(false)
    }
  }

  const rangeLabel = formatRangeLabel(range, intlLocale(locale))

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t('pages.dashboard.title')}
          subtitle={t('pages.dashboard.subtitle')}
          crumbs={[{ label: 'Overview' }, { label: 'Dashboard' }]}
        />
        <DashboardSkeleton />
      </div>
    )
  }

  if (error && !data) {
    return (
      <ErrorState
        title="Unable to load dashboard"
        description={error}
        action={<Button onClick={() => void loadOverview(range, selectedCity)}>Retry</Button>}
      />
    )
  }

  const bookings = data?.bookings
  const customers = data?.customers
  const drivers = data?.drivers
  const fleet = data?.fleet
  const financials = data?.financials
  const financialsAuthorized = Boolean(data?.meta.financials_authorized && financials)
  const authorizedCities = data?.meta.authorized_cities ?? assignedCities

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.dashboard.title')}
        subtitle={
          isCityManager && authorizedCities.length > 0
            ? `${rangeLabel} · Scope: ${selectedCity !== '__all__' ? selectedCity : authorizedCities.join(', ')} · Refreshed ${formatIstRefreshed(data?.meta.refreshed_at)} IST`
            : `${rangeLabel} · Refreshed ${formatIstRefreshed(data?.meta.refreshed_at)} IST`
        }
        crumbs={[{ label: 'Overview' }, { label: 'Dashboard' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isCityManager && authorizedCities.length > 0 ? (
              <Select value={selectedCity} onValueChange={setSelectedCity}>
                <SelectTrigger className="w-[175px]" aria-label="Filter by assigned city">
                  <MapPin className="mr-1.5 h-3.5 w-3.5 text-primary" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {authorizedCities.length > 1 ? (
                    <SelectItem value="__all__">All assigned ({authorizedCities.length})</SelectItem>
                  ) : null}
                  {authorizedCities.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <DateRangeFilter value={range} onChange={setRange} />
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadOverview(range, selectedCity)}
              disabled={loading}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            {canExportBackup ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleDownloadAll()}
                disabled={downloadingBackup}
              >
                <Download className="h-3.5 w-3.5" />
                {downloadingBackup ? 'Downloading…' : 'Download Backup'}
              </Button>
            ) : null}
          </div>
        }
      />

      {!isAdmin ? (
        <PermissionBanner message="Your role has restricted read access to dashboard metrics." />
      ) : null}

      {/* Primary Operational & Financial KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          title="Bookings (Period)"
          value={(bookings?.period_total ?? 0).toLocaleString('en-IN')}
          growth={bookings?.growth_pct ?? undefined}
          icon={Package}
          href="/orders"
        />
        <StatCard
          title="Completed Trips"
          value={(bookings?.completed ?? 0).toLocaleString('en-IN')}
          growth={bookings?.completed_growth_pct ?? undefined}
          icon={Truck}
          accent="#10b981"
          href="/orders"
        />
        <StatCard
          title="Cancelled / Failed"
          value={`${bookings?.cancelled ?? 0} / ${bookings?.failed ?? 0}`}
          icon={TimerOff}
          accent="#ef4444"
          href="/orders"
        />
        <StatCard
          title="Online Drivers (Fresh)"
          value={(drivers?.online ?? 0).toLocaleString('en-IN')}
          icon={Radio}
          accent="#0ea5e9"
          live
          href="/live-tracking"
        />
        <StatCard
          title={financialsAuthorized ? 'Gross Completed Value' : 'Active Customers'}
          value={
            financialsAuthorized && financials
              ? formatINR(Number(financials.gross_completed_booking_value))
              : (customers?.active_in_period ?? 0).toLocaleString('en-IN')
          }
          growth={
            financialsAuthorized && financials
              ? financials.gross_revenue_growth_pct ?? undefined
              : customers?.growth_pct ?? undefined
          }
          icon={financialsAuthorized ? IndianRupee : Users}
          accent="#6366f1"
          href={financialsAuthorized ? '/payments' : '/customers'}
        />
      </div>

      {/* Operational Breakdown Cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Activity className="h-4 w-4 text-primary" />
              Booking Lifecycle (Lifetime vs Period)
            </CardTitle>
            <CardDescription>
              Completion {bookings?.completion_rate_pct ?? 0}% · Cancellation{' '}
              {bookings?.cancellation_rate_pct ?? 0}%
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Today (IST)</p>
              <p className="font-mono text-sm font-semibold">{bookings?.today_bookings ?? 0}</p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Lifetime Total</p>
              <p className="font-mono text-sm font-semibold">{bookings?.lifetime_total ?? 0}</p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Ongoing (Live)</p>
              <p className="font-mono text-sm font-semibold">{bookings?.lifetime_ongoing ?? 0}</p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Searching Driver</p>
              <p className="font-mono text-sm font-semibold">{bookings?.lifetime_searching ?? 0}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Users className="h-4 w-4 text-primary" />
              Customers &amp; Drivers
            </CardTitle>
            <CardDescription>
              Location freshness window: {data?.meta.activity_window_minutes ?? 15}m
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Customers (Reg / Active)</p>
              <p className="font-mono text-sm font-semibold">
                {customers?.total_registered ?? 0} / {customers?.active_in_period ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Returning Customers</p>
              <p className="font-mono text-sm font-semibold">{customers?.returning_in_period ?? 0}</p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Drivers (Appr / Pend)</p>
              <p className="font-mono text-sm font-semibold">
                {drivers?.approved ?? 0} / {drivers?.pending_verification ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Busy / Blocked Drivers</p>
              <p className="font-mono text-sm font-semibold">
                {drivers?.busy ?? 0} / {drivers?.blocked ?? 0}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Truck className="h-4 w-4 text-primary" />
              Fleet &amp; Vehicles
            </CardTitle>
            <CardDescription>
              {fleet?.active_owners ?? 0} active of {fleet?.total_owners ?? 0} fleet owners
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Registered Vehicles</p>
              <p className="font-mono text-sm font-semibold">{fleet?.registered_vehicles ?? 0}</p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Active / Maint.</p>
              <p className="font-mono text-sm font-semibold">
                {fleet?.active_vehicles ?? 0} / {fleet?.maintenance_vehicles ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Assigned / Unassigned</p>
              <p className="font-mono text-sm font-semibold">
                {fleet?.assigned_vehicles ?? 0} / {fleet?.unassigned_vehicles ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-muted-foreground">Active Categories</p>
              <p className="font-mono text-sm font-semibold">{fleet?.vehicle_types_active ?? 0}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Financial Summary (Permission-Gated) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Wallet className="h-4 w-4 text-primary" />
            Financial Summary ({data?.meta.start_date} to {data?.meta.end_date} IST)
          </CardTitle>
          <CardDescription>
            {financialsAuthorized
              ? 'Aligned with Phase 2 reporting: COD-to-online deduplicated, wallet top-ups separated.'
              : 'Restricted: financial figures are hidden for your role.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {financialsAuthorized && financials ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-lg border border-border p-3 text-xs">
                <p className="text-muted-foreground">Gross Completed Value</p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  {formatINR(Number(financials.gross_completed_booking_value))}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3 text-xs">
                <p className="text-muted-foreground">Confirmed Online + Cash</p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  {formatINR(
                    Number(financials.confirmed_customer_payments) +
                      Number(financials.confirmed_cash_collections),
                  )}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3 text-xs">
                <p className="text-muted-foreground">Refunds / Net Collections</p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  {formatINR(Number(financials.processed_refunds))} /{' '}
                  {formatINR(Number(financials.net_collections))}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3 text-xs">
                <p className="text-muted-foreground">Platform Commission / Driver</p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  {formatINR(Number(financials.platform_commission))} /{' '}
                  {formatINR(Number(financials.driver_earnings))}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3 text-xs">
                <p className="text-muted-foreground">Wallet Top-ups / Payouts</p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  {formatINR(Number(financials.wallet_topups))} /{' '}
                  {formatINR(Number(financials.processed_payouts))}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Financial metrics require payments or wallet view permissions.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Vehicle Category Distribution & Recent Bookings */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Vehicle Category Demand</CardTitle>
            <CardDescription>Server-aggregated trips in selected period</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {(fleet?.category_distribution ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">No trips recorded in this period.</p>
            ) : (
              fleet?.category_distribution.map((cat) => (
                <div
                  key={cat.vehicle_category_id}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-foreground">{cat.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {cat.completed_trips} completed of {cat.total_trips}
                    </p>
                  </div>
                  {cat.growth_pct !== null ? (
                    <Badge variant={cat.growth_pct >= 0 ? 'info' : 'outline'}>
                      {cat.growth_pct >= 0 ? `+${cat.growth_pct}%` : `${cat.growth_pct}%`}
                    </Badge>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm">Recent Bookings</CardTitle>
              <CardDescription>Latest bookings from database</CardDescription>
            </div>
            <Link to="/orders" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {(data?.recent_bookings ?? []).length === 0 ? (
              <EmptyState title="No bookings yet" description="Bookings will appear here." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ref</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>State</TableHead>
                    {financialsAuthorized ? <TableHead className="text-right">Fare</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.recent_bookings.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-mono text-xs">{b.ref}</TableCell>
                      <TableCell className="text-xs">{b.customer_name}</TableCell>
                      <TableCell className="text-xs">{b.vehicle_category}</TableCell>
                      <TableCell>
                        <StatusBadge status={b.state} />
                      </TableCell>
                      {financialsAuthorized ? (
                        <TableCell className="text-right font-mono text-xs">
                          {b.fare ? formatINR(Number(b.fare)) : '—'}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
