import { useMemo, useState } from 'react'
import { Bike, Download, Pencil, Plus, Trash2, Truck } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog, SidePanel } from '@/components/ConfirmDialog'
import { PermissionBanner } from '@/components/PermissionBanner'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { RowActionMenu, type RowActionItem } from '@/components/shared/RowActionMenu'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useAdminLanguage } from '@/i18n/LanguageContext'
import { useAuth } from '@/context/AuthContext'
import { useAsyncData } from '@/hooks/useAsyncData'
import { getApiErrorMessage } from '@/api/client'
import {
  createVehicleCategory,
  deleteVehicleCategory,
  listVehicleCategories,
  updateVehicleCategory,
} from '@/api/services/vehicleCategories'
import type { VehicleCategory, VehicleCategoryInput } from '@/api/types'
import { exportCsv, formatINR, paginate } from '@/lib/utils'
import {
  customerVehicleLabel,
  isCustomerAppVehicle,
  pickCustomerAppVehicles,
} from '@/lib/customerVehicles'

const PAGE_SIZE = 10

const emptyForm: VehicleCategoryInput = {
  name: '',
  base_fare: '35.00',
  base_fare_km: '2.00',
  per_km_rate: '9.00',
  minimum_fare: '35.00',
  waiting_per_min: '2.00',
  commission_percent: '15.00',
  max_weight_kg: 20,
  active: true,
  helper_supported: false,
  intra_city_available: true,
  priority_order: 0,
}

function categoryIcon(name: string) {
  const n = name.toLowerCase()
  if (n.includes('2') || n.includes('bike')) return Bike
  return Truck
}

export default function Vehicles() {
  const { t } = useAdminLanguage()
  const { hasPermission } = useAuth()
  const isAdmin = hasPermission('pricing.edit')
  const { data: categories, loading, error, refetch, setData } = useAsyncData(
    listVehicleCategories,
    [],
  )

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [showUnused, setShowUnused] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const [editing, setEditing] = useState<VehicleCategory | null>(null)
  const [form, setForm] = useState<VehicleCategoryInput>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<VehicleCategory | null>(null)

  const customerAppCategories = useMemo(
    () => pickCustomerAppVehicles(categories ?? []),
    [categories],
  )
  const unusedCategories = useMemo(
    () => (categories ?? []).filter((c) => !isCustomerAppVehicle(c.name)),
    [categories],
  )

  const filtered = useMemo(() => {
    const source = showUnused ? unusedCategories : customerAppCategories
    const q = search.trim().toLowerCase()
    return source.filter(
      (c) =>
        !q ||
        customerVehicleLabel(c.name).toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q),
    )
  }, [customerAppCategories, unusedCategories, search, showUnused])

  const paginated = useMemo(() => paginate(filtered, page, PAGE_SIZE), [filtered, page])

  const activeCount = customerAppCategories.filter((c) => c.active).length

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setPanelOpen(true)
  }

  const openEdit = (item: VehicleCategory) => {
    setEditing(item)
    setForm({
      name: item.name,
      base_fare: item.base_fare,
      base_fare_km: item.base_fare_km ?? '2.00',
      per_km_rate: item.per_km_rate,
      minimum_fare: item.minimum_fare ?? item.base_fare,
      waiting_per_min: item.waiting_per_min ?? '2.00',
      commission_percent: item.commission_percent ?? '15.00',
      max_weight_kg: item.max_weight_kg ?? undefined,
      active: item.active,
      helper_supported: item.helper_supported ?? false,
      intra_city_available: item.intra_city_available ?? true,
      priority_order: item.priority_order ?? 0,
      icon: item.icon ?? undefined,
      payload_type: item.payload_type ?? undefined,
    })
    setPanelOpen(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('Name required', { description: 'Enter a vehicle type name.' })
      return
    }
    setSaving(true)
    try {
      if (editing) {
        const updated = await updateVehicleCategory(editing.id, form)
        setData((prev) => prev?.map((c) => (c.id === updated.id ? updated : c)) ?? prev)
        toast.success('Vehicle updated', { description: `${updated.name} saved to backend.` })
      } else {
        const created = await createVehicleCategory(form)
        setData((prev) => [...(prev ?? []), created])
        toast.success('Vehicle added', { description: `${created.name} is now available in apps.` })
      }
      setPanelOpen(false)
    } catch (err) {
      toast.error('Save failed', { description: getApiErrorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteVehicleCategory(deleteTarget.id)
      setData((prev) => prev?.filter((c) => c.id !== deleteTarget.id) ?? prev)
      toast.success('Deleted', { description: `${deleteTarget.name} removed.` })
    } catch (err) {
      toast.error('Delete failed', { description: getApiErrorMessage(err) })
    } finally {
      setDeleteTarget(null)
    }
  }

  const handleExport = () => {
    exportCsv(
      'carryoo-vehicle-categories.csv',
      ['ID', 'Name', 'Base fare', 'Base radius (km)', 'Per km', 'Min fare', 'Max kg', 'Active'],
      filtered.map((c) => [
        c.id,
        c.name,
        c.base_fare,
        c.base_fare_km ?? '0',
        c.per_km_rate,
        c.minimum_fare ?? '',
        c.max_weight_kg ?? '',
        c.active ? 'Yes' : 'No',
      ]),
    )
  }

  const columns: DataTableColumn<VehicleCategory>[] = useMemo(
    () => [
      {
        key: 'type',
        header: 'Type',
        render: (item) => {
          const Icon = categoryIcon(item.name)
          return (
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-foreground">
                  {showUnused ? item.name : customerVehicleLabel(item.name)}
                </p>
                <p className="font-mono text-[11px] text-muted-foreground">{item.name}</p>
              </div>
            </div>
          )
        },
      },
      {
        key: 'base_fare',
        header: 'Base fare',
        align: 'right',
        render: (item) => (
          <span className="font-mono text-xs tabular-nums">
            {formatINR(Number.parseFloat(item.base_fare))}
          </span>
        ),
      },
      {
        key: 'base_fare_km',
        header: 'Base radius',
        align: 'right',
        render: (item) => (
          <span className="font-mono text-xs tabular-nums">
            {item.base_fare_km ? `${item.base_fare_km} km` : '2 km'}
          </span>
        ),
      },
      {
        key: 'per_km_rate',
        header: 'Per km',
        align: 'right',
        render: (item) => (
          <span className="font-mono text-xs tabular-nums">
            {formatINR(Number.parseFloat(item.per_km_rate))}
          </span>
        ),
      },
      {
        key: 'minimum_fare',
        header: 'Min fare',
        align: 'right',
        render: (item) => (
          <span className="font-mono text-xs tabular-nums">
            {item.minimum_fare ? formatINR(Number.parseFloat(item.minimum_fare)) : '—'}
          </span>
        ),
      },
      {
        key: 'commission',
        header: 'Commission',
        align: 'right',
        render: (item) => (
          <Badge variant="info" className="font-mono tabular-nums">
            {item.commission_percent ?? '15.00'}%
          </Badge>
        ),
      },
      {
        key: 'max_weight',
        header: 'Max weight',
        align: 'right',
        render: (item) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {item.max_weight_kg != null ? `${item.max_weight_kg} kg` : '—'}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (item) => (
          <StatusBadge
            status={item.active ? 'Active' : 'Inactive'}
            tone={item.active ? 'active' : 'inactive'}
          />
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (item) => {
          const actions: RowActionItem[] = [
            {
              label: 'Edit',
              icon: <Pencil className="h-3.5 w-3.5" />,
              onSelect: () => openEdit(item),
            },
            ...(isAdmin
              ? [
                  {
                    label: 'Delete',
                    icon: <Trash2 className="h-3.5 w-3.5" />,
                    destructive: true,
                    onSelect: () => setDeleteTarget(item),
                  },
                ]
              : []),
          ]
          return <RowActionMenu actions={actions} ariaLabel={`Actions for ${item.name}`} />
        },
      },
    ],
    [isAdmin, showUnused],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('pages.vehicles.title')}
        subtitle={t('pages.vehicles.subtitle')}
        crumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Vehicle Types' }]}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleExport} disabled={filtered.length === 0}>
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
            <Button size="sm" onClick={openCreate} disabled={!isAdmin}>
              <Plus className="h-3.5 w-3.5" />
              Add vehicle type
            </Button>
          </>
        }
      />

      {!isAdmin ? (
        <PermissionBanner message="You can view vehicle types. Sign in with an admin account to add, edit, or delete." />
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:max-w-xl">
        <Card>
          <CardContent className="flex items-center justify-between p-4 pt-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-primary">
                <Truck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Customer app</p>
                <p className="text-xs text-muted-foreground">2W, Scooty, 3W, Tata ACE</p>
              </div>
            </div>
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {customerAppCategories.length}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4 pt-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--status-success-bg)] text-emerald-600">
                <Bike className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Active</p>
                <p className="text-xs text-muted-foreground">Shown to customers</p>
              </div>
            </div>
            <span className="text-2xl font-bold tabular-nums text-foreground">{activeCount}</span>
          </CardContent>
        </Card>
      </div>

      <TableToolbar
        actions={
          unusedCategories.length > 0 ? (
            <Button
              variant={showUnused ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setShowUnused((prev) => !prev)
                setPage(1)
              }}
            >
              {showUnused ? 'Show customer vehicles' : `Show unused (${unusedCategories.length})`}
            </Button>
          ) : undefined
        }
      >
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v)
            setPage(1)
          }}
          placeholder="Search vehicle type…"
          ariaLabel="Search vehicle types"
        />
      </TableToolbar>

      <DataTable
        data={paginated.items}
        columns={columns}
        getRowKey={(c) => c.id}
        loading={loading}
        error={error}
        onRetry={refetch}
        emptyTitle="No vehicle types"
        emptyDescription="Add your first vehicle category for customer and driver apps."
        emptyAction={
          isAdmin ? (
            <Button size="sm" onClick={openCreate}>
              Add vehicle type
            </Button>
          ) : undefined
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
        open={panelOpen}
        title={editing ? `Edit ${editing.name}` : 'Add vehicle type'}
        onClose={() => setPanelOpen(false)}
        width={520}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-medium sm:col-span-2">
              <span>Name (slug-style, e.g. 2-wheeler)</span>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="3-wheeler"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium">
              <span>Base fare (₹)</span>
              <Input
                value={form.base_fare}
                onChange={(e) => setForm({ ...form, base_fare: e.target.value })}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium">
              <span>Base radius (km)</span>
              <Input
                type="number"
                step="0.1"
                min="0"
                value={form.base_fare_km ?? '2.00'}
                onChange={(e) => setForm({ ...form, base_fare_km: e.target.value })}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium">
              <span>Per km rate (₹)</span>
              <Input
                value={form.per_km_rate}
                onChange={(e) => setForm({ ...form, per_km_rate: e.target.value })}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium">
              <span>Minimum fare (₹)</span>
              <Input
                value={form.minimum_fare ?? ''}
                onChange={(e) => setForm({ ...form, minimum_fare: e.target.value })}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium">
              <span>Waiting / min (₹)</span>
              <Input
                value={form.waiting_per_min ?? ''}
                onChange={(e) => setForm({ ...form, waiting_per_min: e.target.value })}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium">
              <span>Commission (%)</span>
              <Input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={form.commission_percent ?? '15.00'}
                onChange={(e) => setForm({ ...form, commission_percent: e.target.value })}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium">
              <span>Max weight (kg)</span>
              <Input
                type="number"
                value={form.max_weight_kg ?? ''}
                onChange={(e) => setForm({ ...form, max_weight_kg: Number(e.target.value) })}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium">
              <span>Priority order</span>
              <Input
                type="number"
                value={form.priority_order ?? 0}
                onChange={(e) => setForm({ ...form, priority_order: Number(e.target.value) })}
              />
            </label>
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3 text-xs">
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.active ?? true}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
              />
              Active (visible in customer &amp; driver apps)
            </label>
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.helper_supported ?? false}
                onChange={(e) => setForm({ ...form, helper_supported: e.target.checked })}
              />
              Helper supported
            </label>
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.intra_city_available ?? true}
                onChange={(e) => setForm({ ...form, intra_city_available: e.target.checked })}
              />
              Intra-city available
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPanelOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving || !isAdmin}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create vehicle type'}
            </Button>
          </div>
        </div>
      </SidePanel>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete vehicle type?"
        description={`Remove "${deleteTarget?.name}"? Customer and driver apps will stop showing this type.`}
        confirmLabel="Delete"
        tone="danger"
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}
