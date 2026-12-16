import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MapPin, RefreshCw, Truck, ExternalLink } from 'lucide-react'
import { SidePanel } from '@/components/ConfirmDialog'
import LiveMap from '@/components/LiveMap'
import { EmptyState, ErrorState } from '@/components/shared/EmptyState'
import { DashboardSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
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
import { useAdminLanguage } from '@/i18n/LanguageContext'
import { useAsyncData } from '@/hooks/useAsyncData'
import {
  customerVehicleLabel,
  matchesCustomerVehicleFilter,
  type CustomerAppVehicleFilter,
} from '@/lib/customerVehicles'
import { formatCoords, googleMapsUrl } from '@/lib/geo'
import {
  fetchLiveTracking,
  liveTrackingVehicles,
  type LiveDriver,
  type LiveDriverStatus,
} from '@/data/liveTrackingData'
import './LiveTracking.css'

function statusColor(status: LiveDriverStatus) {
  if (status === 'Online') return '#22c55e'
  if (status === 'Busy') return '#f59e0b'
  return '#64748b'
}

export default function LiveTracking() {
  const { t } = useAdminLanguage()
  const [params, setParams] = useSearchParams()
  const { data, loading, error, refetch } = useAsyncData(fetchLiveTracking, [])
  const [statusFilter, setStatusFilter] = useState<'Active now' | 'Online' | 'Busy' | 'All Status'>(
    'Active now',
  )
  const [vehicleFilter, setVehicleFilter] = useState<CustomerAppVehicleFilter>(
    liveTrackingVehicles[0],
  )
  const [selected, setSelected] = useState<LiveDriver | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)

  useEffect(() => {
    const timer = window.setInterval(() => {
      refetch()
    }, 12000)
    return () => window.clearInterval(timer)
  }, [refetch])

  const selectedId = selected?.id ?? null
  useEffect(() => {
    if (!data) return
    const focusId = params.get('driver')
    if (focusId) {
      const match = data.drivers.find((driver) => driver.id === focusId)
      if (match) {
        setSelected(match)
        setPanelOpen(true)
        return
      }
    }
    if (selectedId) {
      const next = data.drivers.find((driver) => driver.id === selectedId)
      if (next) setSelected(next)
    }
  }, [data, params, selectedId])

  const filtered = useMemo(() => {
    if (!data) return []
    return data.drivers.filter((driver) => {
      const matchesStatus =
        statusFilter === 'All Status' ||
        (statusFilter === 'Active now' && (driver.status === 'Online' || driver.status === 'Busy')) ||
        driver.status === statusFilter
      const matchesVehicle = matchesCustomerVehicleFilter(driver.vehicleType, vehicleFilter)
      return matchesStatus && matchesVehicle
    })
  }, [data, statusFilter, vehicleFilter])

  const openDriver = (driver: LiveDriver) => {
    setSelected(driver)
    setPanelOpen(true)
    const next = new URLSearchParams(params)
    next.set('driver', driver.id)
    next.set('filter', 'active')
    setParams(next, { replace: true })
  }

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t('pages.live.title')}
          subtitle="Loading live driver locations…"
          crumbs={[
            { label: 'Dashboard', to: '/' },
            { label: 'Operations' },
            { label: 'Live Tracking' },
          ]}
        />
        <DashboardSkeleton />
      </div>
    )
  }

  if ((error || !data) && !loading) {
    return (
      <ErrorState
        title="Unable to load live tracking"
        description={error ?? 'Could not fetch driver locations.'}
        action={<Button onClick={refetch}>Retry</Button>}
      />
    )
  }

  const live = data!

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('pages.live.title')}
        subtitle={`${live.onlineCount} drivers active now · ${live.drivers.filter((d) => d.hasLocation).length} with GPS · Updated ${live.lastUpdated}`}
        crumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Operations' },
          { label: 'Live Tracking' },
        ]}
        actions={
          <Button variant="outline" size="sm" onClick={refetch}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      <TableToolbar
        actions={
          <span className="text-xs text-muted-foreground">
            Showing <strong className="text-foreground">{filtered.length}</strong> active drivers
          </span>
        }
      >
        <Select
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
        >
          <SelectTrigger className="w-[145px]" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {['Active now', 'Online', 'Busy', 'All Status'].map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={vehicleFilter}
          onValueChange={(v) => setVehicleFilter(v as CustomerAppVehicleFilter)}
        >
          <SelectTrigger className="w-[165px]" aria-label="Filter by vehicle">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {liveTrackingVehicles.map((vehicle) => (
              <SelectItem key={vehicle} value={vehicle}>
                {vehicle}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableToolbar>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Live map</CardTitle>
              <CardDescription>
                {selected
                  ? `${selected.name} · ${selected.hasLocation ? 'GPS lock' : 'Waiting for GPS'}`
                  : 'OpenStreetMap · live GPS'}
              </CardDescription>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Online
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Busy
              </span>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="h-[480px] w-full">
              <LiveMap
                drivers={filtered}
                selectedId={selected?.id ?? null}
                onSelect={openDriver}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="flex max-h-[560px] flex-col overflow-hidden">
          <CardHeader>
            <CardTitle>Active now</CardTitle>
            <CardDescription>{filtered.length} drivers</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-3 pt-0">
            {filtered.length === 0 ? (
              <EmptyState
                icon={<Truck className="h-5 w-5" />}
                title="No active drivers"
                description="Drivers appear here when they go online or start a trip."
              />
            ) : (
              <ul className="space-y-2">
                {filtered.map((driver) => (
                  <li key={driver.id}>
                    <button
                      type="button"
                      onClick={() => openDriver(driver)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        selected?.id === driver.id
                          ? 'border-primary bg-accent/60'
                          : 'border-border bg-card hover:bg-muted/50'
                      }`}
                    >
                      <Avatar className="h-9 w-9">
                        <AvatarFallback
                          style={{
                            backgroundColor: `${statusColor(driver.status)}1a`,
                            color: statusColor(driver.status),
                          }}
                        >
                          {driver.initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-foreground">
                            {driver.name}
                          </span>
                          <StatusBadge status={driver.status} tone={driver.status} />
                        </div>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {driver.vehicle} · {customerVehicleLabel(driver.vehicleType)}
                        </p>
                        {driver.route ? (
                          <p className="flex items-center gap-1 truncate text-[11px] text-foreground">
                            <MapPin className="h-3 w-3 shrink-0 text-primary" />
                            <span className="truncate">
                              {driver.route.pickup} → {driver.route.drop}
                            </span>
                          </p>
                        ) : null}
                        <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                          <span>{driver.hasLocation ? 'GPS live' : 'No GPS yet'}</span>
                          <span>· {driver.speed} km/h</span>
                          {driver.eta !== '—' ? <span>· ETA {driver.eta}</span> : null}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <SidePanel
        open={panelOpen}
        title={selected?.name ?? 'Driver'}
        onClose={() => setPanelOpen(false)}
        width={420}
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Avatar className="h-11 w-11">
                <AvatarFallback
                  style={{
                    backgroundColor: `${statusColor(selected.status)}1a`,
                    color: statusColor(selected.status),
                  }}
                >
                  {selected.initials}
                </AvatarFallback>
              </Avatar>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">{selected.name}</h3>
                <p className="text-xs text-muted-foreground">
                  {selected.phone || '—'} · {selected.city}
                </p>
                <StatusBadge status={selected.status} tone={selected.status} />
              </div>
            </div>

            <dl className="divide-y divide-border rounded-xl border border-border bg-card text-xs">
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted-foreground">Vehicle</dt>
                <dd className="font-medium text-foreground">
                  {customerVehicleLabel(selected.vehicleType)} · {selected.vehicle}
                </dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted-foreground">Speed</dt>
                <dd className="font-mono text-foreground">{selected.speed} km/h</dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted-foreground">ETA</dt>
                <dd className="text-foreground">{selected.eta}</dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted-foreground">GPS</dt>
                <dd className="font-mono text-foreground">
                  {selected.hasLocation
                    ? formatCoords(selected.lat, selected.lng)
                    : 'Not sharing location yet'}
                </dd>
              </div>
            </dl>

            {selected.currentTrip && selected.route ? (
              <div className="rounded-xl border border-border bg-muted/40 p-3.5 text-xs space-y-1">
                <p className="font-semibold text-foreground">Current trip</p>
                <p className="font-mono text-[11px] text-muted-foreground">{selected.currentTrip}</p>
                <p>
                  <strong>Pickup:</strong> {selected.route.pickup}
                </p>
                <p>
                  <strong>Drop:</strong> {selected.route.drop}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Driver is online and available for dispatch.
              </p>
            )}

            {selected.hasLocation ? (
              <Button className="w-full" asChild>
                <a
                  href={googleMapsUrl(selected.lat, selected.lng)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open in Google Maps
                </a>
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">
                Live map pin appears as soon as this driver sends GPS.
              </p>
            )}
          </div>
        ) : null}
      </SidePanel>
    </div>
  )
}
