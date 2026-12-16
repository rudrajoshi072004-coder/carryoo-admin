import { useMemo, useState } from 'react'
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { SidePanel } from '@/components/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/context/AuthContext'
import { useAsyncData } from '@/hooks/useAsyncData'
import { formatINR, paginate } from '@/lib/utils'
import {
  listRefunds,
  updateRefundStatus,
  type RefundApiRecord,
} from '@/api/services/ops'

const PAGE_SIZE = 10

function refundTone(status: string) {
  switch (status.toLowerCase()) {
    case 'processed': return 'completed'
    case 'approved': return 'active'
    case 'requested': return 'pending'
    case 'queued':
    case 'submitted':
    case 'processing':
    case 'reconciliation_required': return 'warning'
    case 'rejected':
    case 'failed': return 'failed'
    default: return 'outline'
  }
}

export default function RefundsPage() {
  const { hasPermission } = useAuth()
  const { data, loading, error, refetch } = useAsyncData(listRefunds, [])
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('all')
  const [selected, setSelected] = useState<RefundApiRecord | null>(null)
  const [mode, setMode] = useState<'approved' | 'rejected' | null>(null)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const canApprove = hasPermission('refunds.approve')
  const canReject = hasPermission('refunds.reject')
  const rows = useMemo(() => data ?? [], [data])
  const filtered = useMemo(
    () => statusFilter === 'all' ? rows : rows.filter((row) => row.status === statusFilter),
    [rows, statusFilter],
  )
  const paged = useMemo(() => paginate(filtered, page, PAGE_SIZE), [filtered, page])

  const openAction = (row: RefundApiRecord, action: 'approved' | 'rejected') => {
    setSelected(row)
    setMode(action)
    setReason('')
  }

  const submitAction = async () => {
    if (!selected || !mode || submitting) return
    if (mode === 'rejected' && !reason.trim()) {
      toast.error('Rejection reason is required')
      return
    }
    setSubmitting(true)
    try {
      await updateRefundStatus(selected.id, {
        status: mode,
        reason: reason.trim() || undefined,
      })
      toast.success(mode === 'approved' ? 'Refund approved' : 'Refund rejected')
      setSelected(null)
      setMode(null)
      await refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Refund update failed')
    } finally {
      setSubmitting(false)
    }
  }

  const columns: DataTableColumn<RefundApiRecord>[] = useMemo(() => [
    {
      key: 'reference',
      header: 'Refund / Booking',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-medium text-primary">{row.id.slice(0, 8).toUpperCase()}</p>
          <p className="text-xs text-muted-foreground">{row.booking_reference || row.booking}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.customer_name || 'Customer'}</p>
          <p className="text-xs text-muted-foreground">{row.customer_phone || '—'}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (row) => (
        <span className="font-mono font-semibold tabular-nums">{formatINR(Number(row.amount) || 0)}</span>
      ),
    },
    {
      key: 'payment',
      header: 'Payment',
      render: (row) => (
        <div>
          <p className="text-xs font-semibold uppercase">{row.execution_channel === 'cash_review' ? 'Cash review' : 'Original payment'}</p>
          <p className="font-mono text-xs text-muted-foreground">{row.payment_reference || row.payment}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status.toUpperCase()} tone={refundTone(row.status)} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        if (row.status !== 'requested') {
          return <span className="text-xs text-muted-foreground">Finalized</span>
        }
        return (
          <div className="flex items-center justify-end gap-1.5" onClick={(event) => event.stopPropagation()}>
            {canApprove ? (
              <Button size="sm" variant="outline" onClick={() => openAction(row, 'approved')}>
                <CheckCircle2 className="h-3 w-3" /> Approve
              </Button>
            ) : null}
            {canReject ? (
              <Button size="sm" variant="destructive" onClick={() => openAction(row, 'rejected')}>
                <XCircle className="h-3 w-3" /> Reject
              </Button>
            ) : null}
          </div>
        )
      },
    },
  ], [canApprove, canReject])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Refunds"
        subtitle="Customer refund requests, decisions and provider execution status"
        crumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Finance' }, { label: 'Refunds' }]}
      />

      <div className="flex items-center justify-between gap-3">
        <Select value={statusFilter} onValueChange={(value) => { setStatusFilter(value); setPage(1) }}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {['requested', 'approved', 'processing', 'processed', 'rejected', 'failed', 'reconciliation_required'].map((status) => (
              <SelectItem key={status} value={status}>{status.toUpperCase()}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => void refetch()} disabled={loading}>
          <RotateCcw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <DataTable
        columns={columns}
        data={paged.items}
        getRowKey={(row) => row.id}
        loading={loading}
        emptyTitle="No refund requests"
        onRowClick={(row) => setSelected(row)}
      />

      <Dialog open={mode !== null && selected !== null} onOpenChange={(open) => { if (!open) { setMode(null); setSelected(null) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{mode === 'approved' ? 'Approve refund' : 'Reject refund'}</DialogTitle>
            <DialogDescription>
              {mode === 'approved'
                ? 'Approve only after reviewing the booking, payment and cumulative refund cap.'
                : 'A rejection reason is required.'}
            </DialogDescription>
          </DialogHeader>
          {mode === 'rejected' ? (
            <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Rejection reason" />
          ) : (
            <div className="rounded-lg border border-border p-3 text-sm">
              <p className="font-medium">{selected?.customer_name || 'Customer'}</p>
              <p className="text-muted-foreground">{selected ? formatINR(Number(selected.amount) || 0) : ''}</p>
              <p className="mt-1 text-xs text-muted-foreground">{selected?.reason || 'No reason provided'}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setMode(null); setSelected(null) }}>Cancel</Button>
            <Button onClick={() => void submitAction()} disabled={submitting}>
              {submitting ? 'Submitting...' : mode === 'approved' ? 'Approve' : 'Reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {selected && mode === null ? (
        <SidePanel open={selected !== null} onClose={() => setSelected(null)} title="Refund details">
          <div className="space-y-3 text-sm">
            <p><span className="text-muted-foreground">Booking:</span> {selected.booking_reference || selected.booking}</p>
            <p><span className="text-muted-foreground">Payment:</span> {selected.payment_reference || selected.payment}</p>
            <p><span className="text-muted-foreground">Amount:</span> {formatINR(Number(selected.amount) || 0)}</p>
            <p><span className="text-muted-foreground">Reason:</span> {selected.reason || '—'}</p>
            <p><span className="text-muted-foreground">Channel:</span> {selected.is_cash_review ? 'Cash review' : 'Original payment'}</p>
            <p><span className="text-muted-foreground">Status:</span> {selected.status}</p>
          </div>
        </SidePanel>
      ) : null}
    </div>
  )
}
