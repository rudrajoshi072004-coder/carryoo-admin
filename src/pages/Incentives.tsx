import { useMemo, useState } from 'react'
import { Plus, Eye, Gift, MapPin, Truck, Users } from 'lucide-react'
import { toast } from 'sonner'
import { SidePanel } from '@/components/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAdminLanguage } from '@/i18n/LanguageContext'
import { useAsyncData } from '@/hooks/useAsyncData'
import { matchesCustomerVehicleFilter, type CustomerAppVehicleFilter } from '@/lib/customerVehicles'
import { formatINR, paginate } from '@/lib/utils'
import { fetchIncentivesAdmin } from '@/api/services/adminData'
import {
  incentiveTypes,
  incentiveStatuses,
  incentiveVehicles,
  type Incentive,
  type IncentiveType,
} from '@/data/incentivesData'

const PAGE_SIZE = 8

async function fetchIncentives() {
  return fetchIncentivesAdmin()
}

const emptyForm = {
  name: '',
  type: 'Peak Hour' as IncentiveType,
  city: 'All cities',
  vehicle: '2 Wheeler',
  bonusAmount: '',
  period: '',
  description: '',
}

export default function Incentives() {
  const { t } = useAdminLanguage()
  const { data: source, loading, error, refetch } = useAsyncData(fetchIncentives, [])

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>(incentiveTypes[0])
  const [statusFilter, setStatusFilter] = useState<string>(incentiveStatuses[0])
  const [cityFilter, setCityFilter] = useState('All Cities')
  const [vehicleFilter, setVehicleFilter] = useState<CustomerAppVehicleFilter>(incentiveVehicles[0])
  const [page, setPage] = useState(1)

  const [createOpen, setCreateOpen] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [selected, setSelected] = useState<Incentive | null>(null)
  const [form, setForm] = useState(emptyForm)

  const filtered = useMemo(() => {
    const incentives = source
    if (!incentives) return []
    const q = search.trim().toLowerCase()
    return incentives.filter((inc) => {
      const matchesSearch =
        !q ||
        inc.id.toLowerCase().includes(q) ||
        inc.name.toLowerCase().includes(q) ||
        inc.city.toLowerCase().includes(q)

      const matchesType = typeFilter === 'All Types' || inc.type === typeFilter
      const matchesStatus = statusFilter === 'All Status' || inc.status === statusFilter
      const matchesCity = cityFilter === 'All Cities' || inc.city === cityFilter
      const matchesVehicle = matchesCustomerVehicleFilter(inc.vehicle, vehicleFilter)

      return matchesSearch && matchesType && matchesStatus && matchesCity && matchesVehicle
    })
  }, [source, search, typeFilter, statusFilter, cityFilter, vehicleFilter])

  const paged = useMemo(() => paginate(filtered, page, PAGE_SIZE), [filtered, page])
  const cityOptions = useMemo(() => {
    const cities = new Set<string>()
    for (const inc of source ?? []) cities.add(inc.city)
    return ['All Cities', ...cities]
  }, [source])

  const openDetail = (inc: Incentive) => {
    setSelected(inc)
    setDetailOpen(true)
  }

  const handleCreate = () => {
    toast.warning('Cash bonuses are not an approved payout', {
      description: 'Commission campaigns are created on Driver Offers. This form does not save a reward.',
    })
  }

  const clearFilters = () => {
    setSearch('')
    setTypeFilter('All Types')
    setStatusFilter('All Status')
    setCityFilter('All Cities')
    setVehicleFilter('All Vehicles')
    setPage(1)
  }

  const columns: DataTableColumn<Incentive>[] = useMemo(
    () => [
      {
        key: 'program',
        header: 'Program',
        render: (inc) => (
          <div>
            <p className="text-xs font-medium text-foreground">{inc.name}</p>
            <p className="font-mono text-[11px] text-muted-foreground">{inc.id}</p>
          </div>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        render: (inc) => <Badge variant="info">{inc.type}</Badge>,
      },
      {
        key: 'city',
        header: 'City',
        render: (inc) => <span className="text-xs">{inc.city}</span>,
      },
      {
        key: 'vehicle',
        header: 'Vehicle',
        render: (inc) => <span className="text-xs text-muted-foreground">{inc.vehicle}</span>,
      },
      {
        key: 'drivers',
        header: 'Drivers',
        align: 'right',
        render: (inc) => (
          <span className="font-mono text-xs tabular-nums">
            {inc.driversAssigned.toLocaleString('en-IN')}
          </span>
        ),
      },
      {
        key: 'bonus',
        header: 'Bonus',
        align: 'right',
        render: (inc) => (
          <span className="font-mono text-xs font-semibold tabular-nums text-emerald-600">
            {inc.rewardLabel ?? formatINR(inc.bonusAmount)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (inc) => <StatusBadge status={inc.status} tone={inc.status} />,
      },
      {
        key: 'period',
        header: 'Period',
        render: (inc) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">{inc.period}</span>
        ),
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
        render: (inc) => (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            aria-label={`View ${inc.name}`}
            onClick={(e) => {
              e.stopPropagation()
              openDetail(inc)
            }}
          >
            <Eye className="h-4 w-4" />
          </Button>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('pages.incentives.title')}
        subtitle={t('pages.incentives.subtitle')}
        crumbs={[{ label: 'Operations' }, { label: 'Incentives' }]}
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Create Incentive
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
          placeholder="Search incentives by name, ID, city…"
          ariaLabel="Search incentives"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={typeFilter}
            onValueChange={(v) => {
              setTypeFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[140px]" aria-label="Filter by type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {incentiveTypes.map((typeOpt) => (
                <SelectItem key={typeOpt} value={typeOpt}>
                  {typeOpt}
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
            <SelectTrigger className="w-[135px]" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {incentiveStatuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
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
            <SelectTrigger className="w-[135px]" aria-label="Filter by city">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {cityOptions.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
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
            <SelectTrigger className="w-[155px]" aria-label="Filter by vehicle">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {incentiveVehicles.map((v) => (
                <SelectItem key={v} value={v}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </TableToolbar>

      <DataTable
        data={paged.items}
        columns={columns}
        getRowKey={(inc) => inc.id}
        loading={loading}
        error={error}
        onRetry={refetch}
        onRowClick={openDetail}
        emptyTitle="No incentives found"
        emptyDescription="Adjust filters or create a new incentive program."
        emptyAction={
          <Button variant="outline" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        }
        pagination={{
          page: paged.page,
          totalPages: paged.totalPages,
          total: paged.total,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
      />

      <SidePanel
        open={createOpen}
        title="Create Incentive"
        onClose={() => setCreateOpen(false)}
        width={520}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            handleCreate()
          }}
        >
          <label className="block space-y-1.5 text-xs font-medium">
            <span>Program name</span>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Mumbai Evening Rush"
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 text-xs font-medium">
              <span>Type</span>
              <Select
                value={form.type}
                onValueChange={(v) => setForm({ ...form, type: v as IncentiveType })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {incentiveTypes
                    .filter((typeOpt) => typeOpt !== 'All Types')
                    .map((typeOpt) => (
                      <SelectItem key={typeOpt} value={typeOpt}>
                        {typeOpt}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <label className="space-y-1.5 text-xs font-medium">
              <span>Bonus amount (₹)</span>
              <Input
                type="number"
                min={0}
                value={form.bonusAmount}
                onChange={(e) => setForm({ ...form, bonusAmount: e.target.value })}
                placeholder="150"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 text-xs font-medium">
              <span>City</span>
              <Select value={form.city} onValueChange={(v) => setForm({ ...form, city: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(cityOptions.filter((c) => c !== 'All Cities').length
                    ? cityOptions.filter((c) => c !== 'All Cities')
                    : ['All cities']
                  ).map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 text-xs font-medium">
              <span>Vehicle</span>
              <Select value={form.vehicle} onValueChange={(v) => setForm({ ...form, vehicle: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {incentiveVehicles
                    .filter((v) => v !== 'All Vehicles')
                    .map((v) => (
                      <SelectItem key={v} value={v}>
                        {v}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <label className="block space-y-1.5 text-xs font-medium">
            <span>Period</span>
            <Input
              value={form.period}
              onChange={(e) => setForm({ ...form, period: e.target.value })}
              placeholder="Mon–Fri · 5:00 PM – 9:00 PM"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-medium">
            <span>Description</span>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe eligibility and bonus rules…"
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Incentive</Button>
          </div>
        </form>
      </SidePanel>

      <SidePanel
        open={detailOpen}
        title={selected?.name ?? 'Incentive Details'}
        onClose={() => setDetailOpen(false)}
        width={520}
      >
        {selected ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status={selected.status} tone={selected.status} />
              <span className="font-mono text-muted-foreground">{selected.id}</span>
            </div>
            <p className="text-sm text-foreground">{selected.description}</p>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-3">
                <MapPin className="h-4 w-4 text-primary" />
                <div>
                  <p className="text-[11px] text-muted-foreground">City</p>
                  <p className="font-semibold text-foreground">{selected.city}</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-3">
                <Truck className="h-4 w-4 text-primary" />
                <div>
                  <p className="text-[11px] text-muted-foreground">Vehicle</p>
                  <p className="font-semibold text-foreground">{selected.vehicle}</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-3">
                <Users className="h-4 w-4 text-primary" />
                <div>
                  <p className="text-[11px] text-muted-foreground">Drivers assigned</p>
                  <p className="font-semibold tabular-nums text-foreground">
                    {selected.driversAssigned.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-3">
                <Gift className="h-4 w-4 text-emerald-600" />
                <div>
                  <p className="text-[11px] text-muted-foreground">Reward</p>
                  <p className="font-semibold tabular-nums text-foreground">
                    {selected.rewardLabel ?? formatINR(selected.bonusAmount)}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-1">
              <p className="font-semibold text-foreground">Assignment</p>
              <p className="text-muted-foreground">{selected.period}</p>
              {selected.targetTrips ? (
                <p className="text-muted-foreground">Trip target: {selected.targetTrips} trips</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold text-foreground">Assigned drivers</p>
              <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                {selected.assignedDrivers.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </SidePanel>
    </div>
  )
}
