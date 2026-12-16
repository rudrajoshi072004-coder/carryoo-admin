import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { History, RefreshCw } from 'lucide-react'
import { fetchAbuseAdminActions, type AbuseAdminActionRow } from '@/api/services/portal'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const ACTIONS = [
  { id: 'all', label: 'All actions' },
  { id: 'FLAG_REVIEWED', label: 'Flag reviewed' },
  { id: 'FLAG_RESOLVED', label: 'Flag resolved' },
  { id: 'FLAG_DISMISSED', label: 'Flag dismissed' },
  { id: 'USER_BLOCKED', label: 'User blocked' },
  { id: 'USER_UNBLOCKED', label: 'User unblocked' },
]

function formatWhen(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

function actionLabel(action: string) {
  return ACTIONS.find((item) => item.id === action)?.label || action
}

function actionTone(action: string): string {
  if (action === 'USER_BLOCKED') return 'cancelled'
  if (action === 'USER_UNBLOCKED' || action === 'FLAG_RESOLVED') return 'completed'
  if (action === 'FLAG_REVIEWED') return 'info'
  return 'warning'
}

export default function ActionHistory() {
  const navigate = useNavigate()
  const [rows, setRows] = useState<AbuseAdminActionRow[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [action, setAction] = useState('all')
  const [customer, setCustomer] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')

  const load = useCallback(
    async (nextPage: number) => {
      setLoading(true)
      setError(null)
      try {
        const data = await fetchAbuseAdminActions({ action, customer, start, end, page: nextPage })
        setRows(data.results)
        setCount(data.count)
        setPage(data.page)
        setPageSize(data.page_size)
      } catch {
        setRows([])
        setCount(0)
        setError('Could not load action history.')
      } finally {
        setLoading(false)
      }
    },
    [action, customer, start, end],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(1)
    }, customer ? 250 : 0)
    return () => window.clearTimeout(timer)
  }, [load, customer])

  const totalPages = Math.max(1, Math.ceil(count / pageSize))

  const columns: DataTableColumn<AbuseAdminActionRow>[] = useMemo(
    () => [
      {
        key: 'action',
        header: 'Action',
        render: (row) => <StatusBadge status={actionLabel(row.action)} tone={actionTone(row.action)} />,
      },
      {
        key: 'admin',
        header: 'Admin',
        render: (row) => (
          <span className="text-xs font-medium text-foreground">
            {row.actor_name || row.actor_phone || '—'}
          </span>
        ),
      },
      {
        key: 'customer',
        header: 'Customer',
        render: (row) => (
          <span className="text-xs text-foreground">
            {row.customer_name || row.customer_phone || '—'}
          </span>
        ),
      },
      {
        key: 'flag',
        header: 'Flag',
        render: (row) => (
          <span className="font-mono text-xs text-muted-foreground">{row.flag_id || '—'}</span>
        ),
      },
      {
        key: 'reason',
        header: 'Reason',
        render: (row) => (
          <p className="max-w-[260px] truncate text-xs text-muted-foreground" title={row.reason || ''}>
            {row.reason || '—'}
          </p>
        ),
      },
      {
        key: 'when',
        header: 'When',
        render: (row) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatWhen(row.created_at)}
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Action history"
        subtitle="Who reviewed, resolved, dismissed, blocked, or unblocked a customer, and why."
        crumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Action history' }]}
        actions={
          <Button size="sm" variant="outline" onClick={() => navigate('/abuse')}>
            Abuse flags
          </Button>
        }
      />

      <TableToolbar
        actions={
          <Button size="sm" variant="outline" onClick={() => void load(page)} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      >
        <SearchInput
          value={customer}
          onChange={setCustomer}
          placeholder="Customer name, phone, or id"
          ariaLabel="Filter by customer"
        />
        <Select value={action} onValueChange={setAction}>
          <SelectTrigger className="w-[170px]" aria-label="Filter by action">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ACTIONS.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          aria-label="Start date"
          className="w-[145px]"
        />
        <Input
          type="date"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          aria-label="End date"
          className="w-[145px]"
        />
      </TableToolbar>

      <DataTable
        data={rows}
        columns={columns}
        getRowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={() => void load(page)}
        emptyTitle="No admin actions"
        emptyDescription="No abuse actions match these filters."
        emptyAction={<History className="h-4 w-4 text-muted-foreground" />}
        pagination={{
          page,
          totalPages,
          total: count,
          pageSize,
          onPageChange: (next) => void load(next),
        }}
      />
    </div>
  )
}
