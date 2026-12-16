import { useCallback, useMemo, useState } from 'react'
import {
  Plus,
  Download,
  RefreshCw,
  Star,
  Eye,
  Users,
  CheckCircle2,
} from 'lucide-react'
import { toast } from 'sonner'
import DriverDrawer from '@/components/DriverDrawer'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { RowActionMenu, type RowActionItem } from '@/components/shared/RowActionMenu'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { matchesCustomerVehicleFilter, type CustomerAppVehicleFilter } from '@/lib/customerVehicles'
import { useAsyncData } from '@/hooks/useAsyncData'
import { fetchDriversAdmin } from '@/api/services/adminData'
import { createPortalDriver, updatePortalDriver } from '@/api/services/portal'
import { getApiErrorMessage } from '@/api/client'
import { useAdminLanguage } from '@/i18n/LanguageContext'
import { excelText, exportCsv, paginate } from '@/lib/utils'
import { invalidateCache } from '@/lib/queryCache'
import {
  driverCities,
  driverStatuses,
  vehicleTypes,
  type Driver,
} from '@/data/driversData'

const PAGE_SIZE = 15

function formatWallet(amount: number) {
  return `₹${amount.toLocaleString('en-IN')}`
}

async function fetchDrivers() {
  return fetchDriversAdmin()
}

export default function Drivers() {
  const { t } = useAdminLanguage()
  const { data: drivers, loading, error, refetch } = useAsyncData(fetchDrivers, [])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<(typeof driverStatuses)[number]>('All Status')
  const [cityFilter, setCityFilter] = useState(driverCities[0])
  const [vehicleFilter, setVehicleFilter] = useState<CustomerAppVehicleFilter>(vehicleTypes[0])
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Driver | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const [approvingId, setApprovingId] = useState<string | null>(null)
  const [kycConfirmDriver, setKycConfirmDriver] = useState<Driver | null>(null)
  const [exporting, setExporting] = useState(false)
  const [favoritingId, setFavoritingId] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [addPhone, setAddPhone] = useState('')
  const [addPassword, setAddPassword] = useState('')
  const [addConfirmPassword, setAddConfirmPassword] = useState('')
  const [adding, setAdding] = useState(false)

  const filtered = useMemo(() => {
    if (!drivers) return []
    const q = search.trim().toLowerCase()
    return drivers.filter((driver) => {
      const matchesSearch =
        !q ||
        driver.name.toLowerCase().includes(q) ||
        driver.id.toLowerCase().includes(q) ||
        (driver.phone ?? '').toLowerCase().includes(q) ||
        driver.city.toLowerCase().includes(q) ||
        (driver.vehicle ?? '').toLowerCase().includes(q)

      const matchesStatus = statusFilter === 'All Status' || driver.status === statusFilter
      const matchesCity = cityFilter === 'All Cities' || driver.city === cityFilter
      const matchesVehicle = matchesCustomerVehicleFilter(driver.vehicleType, vehicleFilter)

      return matchesSearch && matchesStatus && matchesCity && matchesVehicle
    })
  }, [drivers, search, statusFilter, cityFilter, vehicleFilter])

  const paginated = useMemo(() => paginate(filtered, page, PAGE_SIZE), [filtered, page])

  const openDriver = (driver: Driver) => {
    setSelected(driver)
    setDrawerOpen(true)
  }

  const approveDriverKyc = async (driver: Driver) => {
    setApprovingId(driver.id)
    try {
      await updatePortalDriver(driver.id, { kyc_status: 'approved' })
      toast.success('KYC approved', {
        description: `${driver.name} can now receive delivery requests.`,
      })
      refetch()
    } catch (err) {
      toast.error('Could not approve KYC', {
        description: err instanceof Error ? err.message : 'Deploy admin portal PATCH endpoint first.',
      })
    } finally {
      setApprovingId(null)
    }
  }

  const toggleFavorite = useCallback(async (driver: Driver) => {
    const next = !driver.isFavorite
    setFavoritingId(driver.id)
    try {
      await updatePortalDriver(driver.id, { is_favorite: next })
      invalidateCache('GET:/admin/portal/drivers')
      toast.success(next ? 'Added as favorite driver' : 'Removed from favorites', {
        description: next
          ? `${driver.name} gets the first 10 seconds when they are near a customer pickup.`
          : `${driver.name} will be offered trips with everyone else.`,
      })
      refetch()
    } catch (err) {
      toast.error('Could not update favorite', {
        description: err instanceof Error ? err.message : 'Deploy the favorite-driver backend change first.',
      })
    } finally {
      setFavoritingId(null)
    }
  }, [refetch])

  const openAddDriver = () => {
    setAddPhone('')
    setAddPassword('')
    setAddConfirmPassword('')
    setAddOpen(true)
  }

  const handleAddDriver = async () => {
    const phone = addPhone.trim()
    const password = addPassword
    if (!phone) {
      toast.error('Phone required', { description: 'Enter the driver phone number.' })
      return
    }
    if (password.length < 6) {
      toast.error('Password too short', { description: 'Use at least 6 characters.' })
      return
    }
    if (password !== addConfirmPassword) {
      toast.error('Passwords do not match', { description: 'Enter the same password in both fields.' })
      return
    }
    setAdding(true)
    try {
      const created = await createPortalDriver({ phone, password })
      invalidateCache('GET:/admin/portal/drivers')
      setAddOpen(false)
      toast.success('Driver added', {
        description: `${created.phone || phone} can now log in on the driver app with this password.`,
      })
      refetch()
    } catch (err) {
      toast.error('Could not add driver', {
        description: getApiErrorMessage(err),
      })
    } finally {
      setAdding(false)
    }
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      invalidateCache('GET:/admin/portal/drivers')
      const latest = await fetchDriversAdmin()
      const rows = latest.map((d) => [
        excelText(d.displayId ?? d.id),
        d.name,
        excelText(d.phone),
        d.email || '',
        d.vehicleType,
        excelText(d.vehicleDetails.plate !== '—' ? d.vehicleDetails.plate : d.vehicle),
        d.city,
        d.rating,
        d.wallet,
        d.todayEarnings,
        d.status,
        d.trips,
        d.acceptanceRate,
        d.cancellationRate,
        excelText(d.joined),
      ])
      exportCsv(
        'carryoo-drivers.csv',
        [
          'Driver ID',
          'Name',
          'Phone',
          'Email',
          'Vehicle type',
          'Vehicle number',
          'City',
          'Rating',
          'Wallet',
          "Today's earnings",
          'Status',
          'Trips',
          'Acceptance %',
          'Cancellation %',
          'Joined',
        ],
        rows,
      )
      toast.success('Drivers exported', {
        description: `${latest.length} drivers downloaded from backend, including joining date.`,
      })
    } catch (err) {
      toast.error('Export failed', {
        description: err instanceof Error ? err.message : 'Could not fetch drivers from backend.',
      })
    } finally {
      setExporting(false)
    }
  }

  const columns: DataTableColumn<Driver>[] = useMemo(
    () => [
      {
        key: 'driver',
        header: 'Driver',
        render: (driver) => (
          <div className="flex items-center gap-3">
            <Avatar className="h-9 w-9">
              <AvatarFallback
                style={{ backgroundColor: `${driver.accent}18`, color: driver.accent }}
              >
                {driver.initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                <span className="truncate">{driver.name}</span>
                {driver.isFavorite ? (
                  <Badge variant="warning" className="gap-1 px-1.5 py-0 text-[10px]">
                    <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                    Favorite
                  </Badge>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">{driver.gender}</p>
            </div>
          </div>
        ),
      },
      {
        key: 'id',
        header: 'Driver ID',
        render: (driver) => (
          <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
            {driver.displayId ?? `DRV-${driver.id.replace(/-/g, '').slice(-6).toUpperCase()}`}
          </span>
        ),
      },
      {
        key: 'phone',
        header: 'Phone',
        render: (driver) => <span className="whitespace-nowrap text-xs">{driver.phone}</span>,
      },
      {
        key: 'vehicle',
        header: 'Vehicle',
        render: (driver) => (
          <div className="min-w-[110px]">
            <p className="text-xs font-medium text-foreground">{driver.vehicleType}</p>
            <p className="font-mono text-[11px] text-muted-foreground">{driver.vehicleDetails.plate}</p>
          </div>
        ),
      },
      {
        key: 'city',
        header: 'City',
        render: (driver) => <span className="text-xs">{driver.city}</span>,
      },
      {
        key: 'rating',
        header: 'Rating',
        render: (driver) =>
          driver.rating > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium tabular-nums whitespace-nowrap">
              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              {driver.rating.toFixed(2)}
              {driver.ratingCount ? ` (${driver.ratingCount})` : ''}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground whitespace-nowrap">Not rated yet</span>
          ),
      },
      {
        key: 'wallet',
        header: 'Wallet',
        align: 'right',
        render: (driver) => (
          <span className="font-mono text-xs font-medium tabular-nums whitespace-nowrap">
            {formatWallet(driver.wallet)}
          </span>
        ),
      },
      {
        key: 'todayEarnings',
        header: "Today's Earnings",
        align: 'right',
        render: (driver) => (
          <span className="font-mono text-xs tabular-nums whitespace-nowrap">
            {formatWallet(driver.todayEarnings)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (driver) => (
          <div className="flex flex-wrap items-center gap-1">
            <StatusBadge status={driver.status} tone={driver.status} />
            {driver.isBlocked ? <StatusBadge status="Blocked" tone="cancelled" /> : null}
            {!driver.isBlocked && driver.isTemporarilySuspended ? (
              <StatusBadge status="Suspended" tone="warning" />
            ) : null}
          </div>
        ),
      },
      {
        key: 'trips',
        header: 'Trips',
        align: 'right',
        render: (driver) => (
          <span className="font-mono text-xs tabular-nums">
            {driver.trips.toLocaleString('en-IN')}
          </span>
        ),
      },
      {
        key: 'joined',
        header: 'Joined',
        render: (driver) => <span className="text-xs text-muted-foreground whitespace-nowrap">{driver.joined}</span>,
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (driver) => {
          const actions: RowActionItem[] = [
            {
              label: 'View profile',
              icon: <Eye className="h-3.5 w-3.5" />,
              onSelect: () => openDriver(driver),
            },
            ...(driver.status === 'Pending KYC'
              ? [
                  {
                    label: approvingId === driver.id ? 'Approving…' : 'Approve KYC',
                    icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
                    disabled: approvingId === driver.id,
                    onSelect: () => setKycConfirmDriver(driver),
                  },
                ]
              : []),
            {
              label:
                favoritingId === driver.id
                  ? 'Saving…'
                  : driver.isFavorite
                    ? 'Remove from favorites'
                    : 'Add as favorite driver',
              icon: (
                <Star
                  className={`h-3.5 w-3.5 ${driver.isFavorite ? 'fill-amber-500 text-amber-500' : 'text-amber-500'}`}
                />
              ),
              disabled: favoritingId === driver.id,
              onSelect: () => void toggleFavorite(driver),
            },
          ]

          return <RowActionMenu actions={actions} ariaLabel={`Actions for ${driver.name}`} />
        },
      },
    ],
    [approvingId, favoritingId, toggleFavorite],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('pages.drivers.title')}
        subtitle={t('pages.drivers.subtitle')}
        crumbs={[{ label: t('ui.home'), to: '/' }, { label: t('drivers') }]}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={handleExport} disabled={exporting}>
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Exporting…' : 'Export'}
            </Button>
            <Button size="sm" onClick={openAddDriver}>
              <Plus className="h-3.5 w-3.5" />
              Add Driver
            </Button>
          </>
        }
      />

      <TableToolbar>
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v)
            setPage(1)
          }}
          placeholder={t('pages.drivers.search')}
          ariaLabel="Search drivers"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v as (typeof driverStatuses)[number])
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[150px]" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {driverStatuses.map((status) => (
                <SelectItem key={status} value={status}>
                  {status}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={cityFilter}
            onValueChange={(v) => {
              setCityFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[140px]" aria-label="Filter by city">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {driverCities.map((city) => (
                <SelectItem key={city} value={city}>
                  {city}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={vehicleFilter}
            onValueChange={(v) => {
              setVehicleFilter(v as CustomerAppVehicleFilter)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[160px]" aria-label="Filter by vehicle">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {vehicleTypes.map((type) => (
                <SelectItem key={type} value={type}>
                  {type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </TableToolbar>

      <DataTable
        data={paginated.items}
        columns={columns}
        getRowKey={(d) => d.id}
        loading={loading}
        error={error}
        onRetry={refetch}
        onRowClick={openDriver}
        emptyTitle="No drivers found"
        emptyDescription="Try adjusting search or filters to find drivers in your fleet."
        emptyAction={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSearch('')
              setStatusFilter('All Status')
              setCityFilter('All Cities')
              setVehicleFilter('All Vehicles')
              setPage(1)
            }}
          >
            <Users className="h-3.5 w-3.5" />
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

      <DriverDrawer
        driver={selected}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onApproveKyc={(d) => setKycConfirmDriver(d)}
        approvingKyc={selected ? approvingId === selected.id : false}
      />

      <ConfirmDialog
        open={Boolean(kycConfirmDriver)}
        title="Approve Driver KYC"
        description={
          kycConfirmDriver
            ? `Approve KYC for ${kycConfirmDriver.name}? They will immediately be eligible to receive delivery requests.`
            : ''
        }
        confirmLabel="Approve KYC"
        loading={kycConfirmDriver ? approvingId === kycConfirmDriver.id : false}
        onConfirm={async () => {
          if (kycConfirmDriver) await approveDriverKyc(kycConfirmDriver)
        }}
        onClose={() => setKycConfirmDriver(null)}
      />

      <Dialog open={addOpen} onOpenChange={(next) => (!next && !adding ? setAddOpen(false) : undefined)}>
        <DialogContent className="max-w-md">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              void handleAddDriver()
            }}
          >
            <DialogHeader>
              <DialogTitle>Add driver</DialogTitle>
              <DialogDescription>
                Create a driver account. They can log in on the driver app with this phone number and password.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3">
              <label className="block space-y-1.5 text-xs font-medium text-foreground">
                <span>Phone number</span>
                <Input
                  type="tel"
                  value={addPhone}
                  onChange={(e) => setAddPhone(e.target.value)}
                  placeholder="9175504990"
                  autoComplete="tel"
                  autoFocus
                  required
                  disabled={adding}
                />
              </label>
              <label className="block space-y-1.5 text-xs font-medium text-foreground">
                <span>Password</span>
                <Input
                  type="password"
                  value={addPassword}
                  onChange={(e) => setAddPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  disabled={adding}
                />
              </label>
              <label className="block space-y-1.5 text-xs font-medium text-foreground">
                <span>Confirm password</span>
                <Input
                  type="password"
                  value={addConfirmPassword}
                  onChange={(e) => setAddConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  disabled={adding}
                />
              </label>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)} disabled={adding}>
                Cancel
              </Button>
              <Button type="submit" disabled={adding}>
                {adding ? 'Adding…' : 'Add driver'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
