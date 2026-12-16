import { useMemo, useState } from 'react'
import { RotateCcw, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/context/AuthContext'
import { useAsyncData } from '@/hooks/useAsyncData'
import { paginate } from '@/lib/utils'
import {
  fetchReconciliationOverview,
  fetchReconciliationRuns,
  fetchReconciliationExceptions,
  startReconciliationRun,
  updateReconciliationException,
  type ReconciliationException,
  type ReconciliationRun,
} from '@/api/services/reconciliation'

const PAGE_SIZE = 10

export default function ReconciliationPage() {
  const { hasPermission, user } = useAuth()
  const [category, setCategory] = useState('all')
  const [severity, setSeverity] = useState('all')
  const [resolution, setResolution] = useState('all')
  const [page, setPage] = useState(1)
  const [runPage, setRunPage] = useState(1)
  const [starting, setStarting] = useState(false)

  const canRun = user?.role === 'super_admin' && hasPermission('reconciliation.run')
  const canInvestigate = hasPermission('reconciliation.investigate')

  const { data, loading, error, refetch } = useAsyncData(async () => {
    const [overview, runs, exceptions] = await Promise.all([
      fetchReconciliationOverview(),
      fetchReconciliationRuns(),
      fetchReconciliationExceptions({
        category: category === 'all' ? undefined : category,
        severity: severity === 'all' ? undefined : severity,
        resolution: resolution === 'all' ? undefined : resolution,
      }),
    ])
    return { overview, runs, exceptions }
  }, [category, severity, resolution])

  const runs = data?.runs ?? []
  const pagedRuns = paginate(runs, runPage, PAGE_SIZE)
  const exceptions = useMemo(() => data?.exceptions ?? [], [data])
  const paged = useMemo(() => paginate(exceptions, page, PAGE_SIZE), [exceptions, page])

  const columns: DataTableColumn<ReconciliationException>[] = useMemo(() => [
    {
      key: 'resource',
      header: 'Resource',
      render: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.resource_type}</p>
          <p className="font-mono text-xs text-muted-foreground">{row.resource_id}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => <span className="text-xs font-semibold uppercase">{row.category}</span>,
    },
    {
      key: 'discrepancy',
      header: 'Discrepancy',
      render: (row) => (
        <div className="max-w-[260px]">
          <p className="text-xs font-medium">{row.discrepancy_type}</p>
          <p className="truncate text-xs text-muted-foreground">
            Expected: {row.expected_value || '—'} · Actual: {row.actual_value || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'severity',
      header: 'Severity',
      render: (row) => <StatusBadge status={row.severity.toUpperCase()} tone={row.severity === 'critical' ? 'failed' : row.severity === 'high' ? 'warning' : 'pending'} />,
    },
    {
      key: 'provider',
      header: 'Provider',
      render: (row) => <span className="font-mono text-xs text-muted-foreground">{row.provider_reference || '—'}</span>,
    },
    {
      key: 'resolution',
      header: 'Resolution',
      render: (row) => (
        canInvestigate ? (
          <Select
            value={row.resolution_state}
            onValueChange={async (value) => {
              try {
                await updateReconciliationException(row.id, value)
                await refetch()
                toast.success('Resolution updated')
              } catch (err) {
                toast.error(err instanceof Error ? err.message : 'Could not update exception')
              }
            }}
          >
            <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {['open', 'investigating', 'resolved', 'accepted'].map((state) => (
                <SelectItem key={state} value={state}>{state.toUpperCase()}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : <StatusBadge status={row.resolution_state.toUpperCase()} tone="pending" />
      ),
    },
  ], [canInvestigate, refetch])

  const runColumns: DataTableColumn<ReconciliationRun>[] = useMemo(() => [
    {
      key: 'id',
      header: 'Run',
      render: (row) => <span className="font-mono text-xs">{row.id.slice(0, 8).toUpperCase()}</span>,
    },
    { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status.toUpperCase()} tone={row.status === 'completed' ? 'completed' : row.status === 'partial' ? 'warning' : 'failed'} /> },
    { key: 'examined', header: 'Examined', align: 'right', render: (row) => <span>{row.records_examined}</span> },
    { key: 'matched', header: 'Matched', align: 'right', render: (row) => <span>{row.matched_records}</span> },
    { key: 'exceptions', header: 'Exceptions', align: 'right', render: (row) => <span>{row.exceptions_detected}</span> },
  ], [])

  async function startRun() {
    if (!canRun || starting) return
    setStarting(true)
    try {
      await startReconciliationRun()
      await refetch()
      toast.success('Reconciliation run completed')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start reconciliation')
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial reconciliation"
        subtitle="Daily financial consistency, provider exceptions and investigation state"
        crumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Finance' }, { label: 'Reconciliation' }]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Select value={category} onValueChange={(value) => { setCategory(value); setPage(1) }}>
            <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {['all', 'payments', 'wallet', 'payout', 'refund', 'coupon', 'incentive', 'gst'].map((value) => (
                <SelectItem key={value} value={value}>{value === 'all' ? 'All categories' : value.toUpperCase()}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={severity} onValueChange={(value) => { setSeverity(value); setPage(1) }}>
            <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {['all', 'low', 'medium', 'high', 'critical'].map((value) => (
                <SelectItem key={value} value={value}>{value === 'all' ? 'All severity' : value.toUpperCase()}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={resolution} onValueChange={(value) => { setResolution(value); setPage(1) }}>
            <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {['all', 'open', 'investigating', 'resolved', 'accepted'].map((value) => (
                <SelectItem key={value} value={value}>{value === 'all' ? 'All resolution' : value.toUpperCase()}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {canRun ? (
          <Button onClick={() => void startRun()} disabled={starting}>
            <ShieldCheck className="h-4 w-4" /> {starting ? 'Running...' : 'Start reconciliation'}
          </Button>
        ) : null}
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {data?.overview.last_completed_run ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            ['Last status', data.overview.last_completed_run.status],
            ['Examined', data.overview.last_completed_run.records_examined],
            ['Matched', data.overview.last_completed_run.matched_records],
            ['Exceptions', data.overview.last_completed_run.exceptions_detected],
            ['Provider unavailable', data.overview.last_completed_run.provider_unavailable],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 font-semibold">{value}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="space-y-3">
        <h2 className="text-sm font-semibold">Run history</h2>
        <DataTable
          columns={runColumns}
          data={pagedRuns.items}
          getRowKey={(row) => row.id}
          loading={loading}
          emptyTitle="No reconciliation runs"
          pagination={{
            page: runPage,
            totalPages: Math.max(1, Math.ceil(runs.length / PAGE_SIZE)),
            total: runs.length,
            pageSize: PAGE_SIZE,
            onPageChange: setRunPage,
          }}
        />
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold">Financial exceptions</h2>
        <DataTable
          columns={columns}
          data={paged.items}
          getRowKey={(row) => row.id}
          loading={loading}
          emptyTitle="No financial discrepancies"
          pagination={{
            page,
            totalPages: Math.max(1, Math.ceil(exceptions.length / PAGE_SIZE)),
            total: exceptions.length,
            pageSize: PAGE_SIZE,
            onPageChange: setPage,
          }}
        />
      </div>
      <Button variant="outline" onClick={() => void refetch()} disabled={loading}>
        <RotateCcw className="h-4 w-4" /> Refresh
      </Button>
    </div>
  )
}
