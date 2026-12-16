import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CircleX, MapPin, RefreshCw, Route, TrendingUp, Users } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { getApiErrorMessage } from '@/api/client'
import {
  fetchAnalyticsFull,
  fetchDashboardOverview,
  type AnalyticsDatePreset,
  type AnalyticsFullResponse,
  type AnalyticsGranularity,
  type DashboardOverviewResponse,
} from '@/api/services/analytics'
import { ErrorState } from '@/components/shared/EmptyState'
import { DashboardSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAdminLanguage } from '@/i18n/LanguageContext'
import { formatINR } from '@/lib/utils'

const chartTooltipStyle = {
  background: 'var(--cy-surface)',
  border: '1px solid var(--cy-border)',
  borderRadius: 12,
  fontSize: 12,
  boxShadow: 'var(--cy-shadow-md)',
}

const axisTick = { fill: 'var(--cy-text-muted)', fontSize: 11 }
const HEAT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function heatColor(trips: number) {
  if (trips >= 20) return '#1d4ed8'
  if (trips >= 10) return '#2563eb'
  if (trips >= 5) return '#3b82f6'
  if (trips >= 1) return '#93c5fd'
  return '#e2e8f0'
}

function formatIstRefreshed(iso: string | undefined): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export default function Analytics() {
  const { user, assignedCities } = useAuth()
  const isCityManager = user?.role === 'city_manager'
  const { t } = useAdminLanguage()
  const [preset, setPreset] = useState<AnalyticsDatePreset>('last_30_days')
  const [granularity, setGranularity] = useState<AnalyticsGranularity>('daily')
  const [selectedCity, setSelectedCity] = useState<string>('__all__')
  const [analytics, setAnalytics] = useState<AnalyticsFullResponse | null>(null)
  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const epochRef = useRef(0)

  const loadAnalytics = useCallback(async () => {
    const epoch = ++epochRef.current
    setLoading(true)
    setError(null)
    try {
      const params = {
        date_preset: preset,
        granularity,
        ...(selectedCity !== '__all__' ? { city: selectedCity } : {}),
      }
      const [fullRes, ovRes] = await Promise.all([
        fetchAnalyticsFull(params),
        fetchDashboardOverview(params),
      ])
      if (epoch === epochRef.current) {
        setAnalytics(fullRes)
        setOverview(ovRes)
      }
    } catch (err: unknown) {
      if (epoch !== epochRef.current) return
      setError(getApiErrorMessage(err))
    } finally {
      if (epoch === epochRef.current) {
        setLoading(false)
      }
    }
  }, [preset, granularity, selectedCity])

  useEffect(() => {
    void loadAnalytics()
  }, [loadAnalytics])

  if (loading && !analytics) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t('pages.analytics.title')}
          subtitle={t('pages.analytics.subtitle')}
          crumbs={[{ label: 'Insights' }, { label: 'Analytics' }]}
        />
        <DashboardSkeleton />
      </div>
    )
  }

  if (error && !analytics) {
    return (
      <ErrorState
        title="Unable to load analytics"
        description={error}
        action={<Button onClick={() => void loadAnalytics()}>Retry</Button>}
      />
    )
  }

  const financialsAuthorized = Boolean(analytics?.meta.financials_authorized)
  const rawTrends: AnalyticsFullResponse['trends'] = analytics?.trends ?? []
  const trendData = rawTrends.map((row) => ({
    ...row,
    gross_num: row.gross_booking_value ? Number(row.gross_booking_value) : 0,
    collections_num: row.confirmed_collections ? Number(row.confirmed_collections) : 0,
    commission_num: row.platform_commission ? Number(row.platform_commission) : 0,
  }))

  const heatLookup = new Map<string, number>()
  for (const cell of analytics?.booking_breakdown.heatmap_grid ?? []) {
    heatLookup.set(`${cell.day}:${cell.hour}`, cell.bookings)
  }

  const authorizedCities = analytics?.meta.authorized_cities ?? assignedCities

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.analytics.title')}
        subtitle={
          isCityManager && authorizedCities.length > 0
            ? `${analytics?.meta.start_date ?? ''} to ${analytics?.meta.end_date ?? ''} (IST) · Scope: ${selectedCity !== '__all__' ? selectedCity : authorizedCities.join(', ')} · Refreshed ${formatIstRefreshed(analytics?.meta.refreshed_at)}`
            : `${analytics?.meta.start_date ?? ''} to ${analytics?.meta.end_date ?? ''} (IST) · Refreshed ${formatIstRefreshed(analytics?.meta.refreshed_at)}`
        }
        crumbs={[{ label: 'Insights' }, { label: 'Analytics' }]}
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
            <Select value={preset} onValueChange={(v) => setPreset(v as AnalyticsDatePreset)}>
              <SelectTrigger className="w-[150px]" aria-label="Date preset">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="yesterday">Yesterday</SelectItem>
                <SelectItem value="last_7_days">Last 7 Days</SelectItem>
                <SelectItem value="last_30_days">Last 30 Days</SelectItem>
                <SelectItem value="this_month">This Month</SelectItem>
                <SelectItem value="last_month">Last Month</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={granularity}
              onValueChange={(v) => setGranularity(v as AnalyticsGranularity)}
            >
              <SelectTrigger className="w-[130px]" aria-label="Trend granularity">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadAnalytics()}
              disabled={loading}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Period Bookings</span>
              <Route className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-1 font-mono text-xl font-semibold">
              {(overview?.bookings.period_total ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Completion: {overview?.bookings.completion_rate_pct ?? 0}%
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {financialsAuthorized ? 'Gross Completed Value' : 'Active Customers'}
              </span>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1 font-mono text-xl font-semibold">
              {financialsAuthorized && overview?.financials
                ? formatINR(Number(overview.financials.gross_completed_booking_value))
                : (overview?.customers.active_in_period ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {financialsAuthorized && overview?.financials?.avg_completed_trip_value
                ? `Avg trip: ${formatINR(Number(overview.financials.avg_completed_trip_value))}`
                : 'Financial values restricted'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>New / Returning Customers</span>
              <Users className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-1 font-mono text-xl font-semibold">
              {overview?.customers.new_in_period ?? 0} /{' '}
              {overview?.customers.returning_in_period ?? 0}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              With completed trips: {overview?.customers.with_completed_bookings ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Cancellations</span>
              <CircleX className="h-4 w-4 text-destructive" />
            </div>
            <p className="mt-1 font-mono text-xl font-semibold">
              {(overview?.bookings.cancelled ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Rate: {overview?.bookings.cancellation_rate_pct ?? 0}%
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Trends Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Booking Trends ({granularity})</CardTitle>
            <CardDescription>Completed vs cancelled bookings in IST</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {trendData.length === 0 ? (
              <p className="text-xs text-muted-foreground">No bookings in selected range.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cy-border)" />
                  <XAxis dataKey="bucket" tick={axisTick} />
                  <YAxis tick={axisTick} />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Legend />
                  <Bar dataKey="completed_bookings" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cancelled_bookings" name="Cancelled" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {financialsAuthorized ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Revenue &amp; Collections Trend ({granularity})</CardTitle>
              <CardDescription>Gross booking value vs confirmed collections &amp; commission</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              {trendData.length === 0 ? (
                <p className="text-xs text-muted-foreground">No financial data in selected range.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--cy-border)" />
                    <XAxis dataKey="bucket" tick={axisTick} />
                    <YAxis tick={axisTick} />
                    <Tooltip contentStyle={chartTooltipStyle} />
                    <Legend />
                    <Area type="monotone" dataKey="gross_num" name="Gross Value" stroke="#2563eb" fill="#93c5fd" fillOpacity={0.35} />
                    <Area type="monotone" dataKey="collections_num" name="Collections" stroke="#10b981" fill="#6ee7b7" fillOpacity={0.25} />
                    <Area type="monotone" dataKey="commission_num" name="Commission" stroke="#6366f1" fill="#c7d2fe" fillOpacity={0.25} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Peak Booking Hours (IST)</CardTitle>
              <CardDescription>Hourly booking volume (00:00–23:00 IST)</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.booking_breakdown.peak_hours ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cy-border)" />
                  <XAxis dataKey="label" tick={axisTick} interval={3} />
                  <YAxis tick={axisTick} />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Bar dataKey="bookings" name="Bookings" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Peak Hours (when financials shown) + Demand Heatmap */}
      <div className="grid gap-4 lg:grid-cols-2">
        {financialsAuthorized ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Peak Booking Hours (IST)</CardTitle>
              <CardDescription>Actual ExtractHour(created_at) distribution</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.booking_breakdown.peak_hours ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cy-border)" />
                  <XAxis dataKey="label" tick={axisTick} interval={3} />
                  <YAxis tick={axisTick} />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Bar dataKey="bookings" name="Bookings" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        ) : null}

        <Card className={financialsAuthorized ? '' : 'lg:col-span-2'}>
          <CardHeader>
            <CardTitle className="text-sm">Demand Heatmap (Day × Hour IST)</CardTitle>
            <CardDescription>Server-aggregated booking counts by weekday and hour</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <div className="min-w-[520px] space-y-1">
              {HEAT_DAYS.map((day) => (
                <div key={day} className="flex items-center gap-1">
                  <span className="w-8 text-[10px] text-muted-foreground">{day}</span>
                  <div className="grid flex-1 grid-cols-24 gap-0.5">
                    {Array.from({ length: 24 }, (_, hr) => {
                      const val = heatLookup.get(`${day}:${hr}`) ?? 0
                      return (
                        <div
                          key={hr}
                          title={`${day} ${String(hr).padStart(2, '0')}:00 IST — ${val} bookings`}
                          className="h-4 rounded-[2px]"
                          style={{ backgroundColor: heatColor(val) }}
                        />
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top Drivers, Geographical Zones, and Cancellations */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Top Drivers</CardTitle>
            <CardDescription>By completed trips &amp; weighted rating</CardDescription>
          </CardHeader>
          <CardContent>
            {(analytics?.driver_analytics.top_drivers ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">No completed driver trips in range.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Driver</TableHead>
                    <TableHead className="text-right">Trips</TableHead>
                    <TableHead className="text-right">Rating</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {analytics?.driver_analytics.top_drivers.slice(0, 8).map((d) => (
                    <TableRow key={d.driver_id}>
                      <TableCell className="text-xs font-medium">{d.name}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{d.completed_trips}</TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {d.rating_count > 0 ? `${d.rating_avg.toFixed(2)} (${d.rating_count})` : '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Service Zones</CardTitle>
            <CardDescription>Actual zone attribution (unassigned shown explicitly)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {(analytics?.geographical_analytics.service_zones ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">No zone data in range.</p>
            ) : (
              analytics?.geographical_analytics.service_zones.map((z, idx) => (
                <div
                  key={z.service_zone_id ?? `unassigned-${idx}`}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium">{z.zone_name}</p>
                    <p className="text-[11px] text-muted-foreground">{z.city}</p>
                  </div>
                  <Badge variant="outline">
                    {z.completed_trips}/{z.total_trips}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Cancellation Breakdown</CardTitle>
            <CardDescription>Actual actor state and recorded reason</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {(analytics?.cancellation_analytics.reasons ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">No cancellations in range.</p>
            ) : (
              analytics?.cancellation_analytics.reasons.map((r, idx) => (
                <div
                  key={`${r.actor_state}-${r.reason}-${idx}`}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium">{r.reason}</p>
                    <p className="text-[11px] text-muted-foreground">{r.actor_state}</p>
                  </div>
                  <Badge variant="outline">{r.count}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
