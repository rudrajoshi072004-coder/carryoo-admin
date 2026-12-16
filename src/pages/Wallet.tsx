import { useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Clock,
  Wallet as WalletIcon,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { SidePanel } from '@/components/ConfirmDialog'
import { StatCard } from '@/components/dashboard/StatCard'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/context/AuthContext'
import { useAdminLanguage } from '@/i18n/LanguageContext'
import { useAsyncData } from '@/hooks/useAsyncData'
import { formatINR, formatINRCompact, paginate } from '@/lib/utils'
import { fetchWallet, type WalletHistoryEntry } from '@/data/walletData'
import { listPayouts, updatePayoutStatus, type PayoutApiRecord } from '@/api/services/ops'

const PAGE_SIZE = 10

const PAYOUT_STATUS_FILTERS = [
  'all',
  'requested',
  'approved',
  'queued',
  'submitted',
  'processing',
  'processed',
  'rejected',
  'cancelled',
  'failed',
  'reversed',
  'reconciliation_required',
] as const

function formatDateTime(iso?: string) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function payoutTone(status: string): string {
  switch (status.toLowerCase()) {
    case 'processed':
      return 'completed'
    case 'approved':
      return 'active'
    case 'requested':
      return 'pending'
    case 'queued':
    case 'submitted':
    case 'processing':
    case 'reconciliation_required':
      return 'warning'
    case 'rejected':
      return 'failed'
    default:
      return 'outline'
  }
}

async function fetchWalletAndPayouts() {
  const [walletData, payouts] = await Promise.all([fetchWallet(), listPayouts()])
  return { walletData, payouts }
}

export default function WalletPage() {
  const { t } = useAdminLanguage()
  const { hasPermission } = useAuth()
  const { data, loading, error, refetch } = useAsyncData(fetchWalletAndPayouts, [])
  const [ledgerPage, setLedgerPage] = useState(1)
  const [payoutPage, setPayoutPage] = useState(1)
  const [payoutStatusFilter, setPayoutStatusFilter] = useState<(typeof PAYOUT_STATUS_FILTERS)[number]>('all')
  const [selectedLedger, setSelectedLedger] = useState<WalletHistoryEntry | null>(null)
  const [ledgerPanelOpen, setLedgerPanelOpen] = useState(false)

  const [selectedPayout, setSelectedPayout] = useState<PayoutApiRecord | null>(null)
  const [actionMode, setActionMode] = useState<'approved' | 'rejected' | null>(null)
  const [actionNotes, setActionNotes] = useState('')
  const [submittingPayout, setSubmittingPayout] = useState(false)

  const canApprovePayout = hasPermission('payouts.approve')
  const canRejectPayout = hasPermission('payouts.reject')

  const summary = data?.walletData.summary
  const history = useMemo(() => data?.walletData.history ?? [], [data])
  const payouts = useMemo(() => data?.payouts ?? [], [data])

  const filteredPayouts = useMemo(() => {
    if (payoutStatusFilter === 'all') return payouts
    return payouts.filter((p) => String(p.status).toLowerCase() === payoutStatusFilter)
  }, [payouts, payoutStatusFilter])

  const pagedLedger = useMemo(() => paginate(history, ledgerPage, PAGE_SIZE), [history, ledgerPage])
  const pagedPayouts = useMemo(() => paginate(filteredPayouts, payoutPage, PAGE_SIZE), [filteredPayouts, payoutPage])

  const pendingPayoutStats = useMemo(() => {
    const active = payouts.filter((p) =>
      ['requested', 'approved', 'queued', 'submitted', 'processing', 'reconciliation_required'].includes(
        String(p.status),
      ),
    )
    const total = active.reduce((s, p) => s + (Number.parseFloat(String(p.amount ?? '0')) || 0), 0)
    return { count: active.length, total }
  }, [payouts])

  const openPayoutAction = (payout: PayoutApiRecord, mode: 'approved' | 'rejected') => {
    setSelectedPayout(payout)
    setActionMode(mode)
    setActionNotes('')
  }

  const handleConfirmPayoutAction = async () => {
    if (!selectedPayout || !actionMode || submittingPayout) return
    if (actionMode === 'rejected' && !actionNotes.trim()) {
      toast.error('Rejection reason is required')
      return
    }
    setSubmittingPayout(true)
    try {
      await updatePayoutStatus(selectedPayout.id, {
        status: actionMode,
        notes: actionNotes.trim() || undefined,
      })
      toast.success(
        actionMode === 'approved'
          ? 'Payout approved (awaiting automated provider execution)'
          : 'Payout rejected and wallet balance restored',
      )
      setActionMode(null)
      setSelectedPayout(null)
      await refetch()
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Unable to update payout status'
      toast.error('Payout update failed', { description: msg })
    } finally {
      setSubmittingPayout(false)
    }
  }

  const payoutColumns: DataTableColumn<PayoutApiRecord>[] = useMemo(
    () => [
      {
        key: 'ref',
        header: 'Payout Ref',
        render: (p) => (
          <span className="font-mono text-xs font-medium text-primary whitespace-nowrap">
            {p.payout_reference || `PAY-${String(p.id).slice(-6).toUpperCase()}`}
          </span>
        ),
      },
      {
        key: 'driver',
        header: 'Driver',
        render: (p) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{p.driver_name || 'Driver'}</p>
            <p className="text-xs text-muted-foreground">{p.driver_phone || String(p.id)}</p>
          </div>
        ),
      },
      {
        key: 'destination',
        header: 'Destination',
        render: (p) => (
          <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
            {p.masked_destination || '—'}
          </span>
        ),
      },
      {
        key: 'amount',
        header: 'Requested',
        align: 'right',
        render: (p) => (
          <span className="font-mono font-semibold tabular-nums whitespace-nowrap">
            {formatINR(Number.parseFloat(String(p.amount ?? '0')) || 0)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (p) => <StatusBadge status={String(p.status).toUpperCase()} tone={payoutTone(String(p.status))} />,
      },
      {
        key: 'execution',
        header: 'Execution',
        render: (p) => (
          <div className="max-w-[180px] text-xs">
            <p className="text-foreground">{p.execution_status || p.status}</p>
            <p className="text-muted-foreground">{p.beneficiary_verification_status || 'Beneficiary verification unavailable'}</p>
          </div>
        ),
      },
      {
        key: 'review',
        header: 'Review Info',
        render: (p) => (
          <div className="max-w-[200px] truncate text-xs text-muted-foreground">
            {p.processed_by_phone ? `By ${p.processed_by_phone}` : 'Unreviewed'}
            {p.processed_reference ? ` · ${p.processed_reference}` : ''}
            {p.notes ? ` · ${p.notes}` : ''}
          </div>
        ),
      },
      {
        key: 'date',
        header: 'Requested At',
        render: (p) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatDateTime(p.created_at)}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (p) => {
          const st = String(p.status).toLowerCase()
          const isRequested = st === 'requested'
          const isApproved = st === 'approved'
          if (!isRequested && !isApproved) {
            return <span className="text-xs text-muted-foreground">Finalized</span>
          }
          return (
            <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
              {isRequested && canApprovePayout ? (
                <Button size="sm" variant="outline" onClick={() => openPayoutAction(p, 'approved')}>
                  <CheckCircle2 className="h-3 w-3" />
                  Approve
                </Button>
              ) : null}
              {isApproved ? (
                <span className="text-xs text-muted-foreground whitespace-nowrap">Awaiting Provider</span>
              ) : null}
              {(isRequested || isApproved) && canRejectPayout ? (
                <Button size="sm" variant="destructive" onClick={() => openPayoutAction(p, 'rejected')}>
                  <XCircle className="h-3 w-3" />
                  Reject
                </Button>
              ) : null}
            </div>
          )
        },
      },
    ],
    [canApprovePayout, canRejectPayout],
  )

  const ledgerColumns: DataTableColumn<WalletHistoryEntry>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'Entry ID',
        render: (entry) => (
          <span className="font-mono text-xs font-medium text-primary whitespace-nowrap">
            {entry.id.slice(0, 8).toUpperCase()}
          </span>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        render: (entry) => <StatusBadge status={entry.type} tone={entry.type === 'Credit' ? 'completed' : 'pending'} />,
      },
      {
        key: 'description',
        header: 'Description',
        render: (entry) => (
          <span className="max-w-[240px] truncate text-sm text-foreground block">{entry.description}</span>
        ),
      },
      {
        key: 'party',
        header: 'Reference',
        render: (entry) => <span className="font-mono text-xs text-muted-foreground">{entry.party || '—'}</span>,
      },
      {
        key: 'amount',
        header: 'Amount',
        align: 'right',
        render: (entry) => {
          const isDebit = entry.type === 'Debit' || entry.type === 'Withdrawal'
          return (
            <span
              className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                isDebit ? 'text-destructive' : 'text-[var(--status-success-text)]'
              }`}
            >
              {isDebit ? '−' : '+'}
              {formatINR(Math.abs(entry.amount))}
            </span>
          )
        },
      },
      {
        key: 'balance',
        header: 'Balance After',
        align: 'right',
        render: (entry) => (
          <span className="font-mono text-xs tabular-nums text-muted-foreground whitespace-nowrap">
            {formatINR(entry.balance)}
          </span>
        ),
      },
      {
        key: 'timestamp',
        header: 'Timestamp',
        render: (entry) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {entry.date}, {entry.time}
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('wallet.title')}
        subtitle={t('wallet.subtitle')}
        crumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Finance' },
          { label: 'Wallet & Payouts' },
        ]}
      />

      {summary ? (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5" aria-label="Wallet summary">
          <StatCard
            title="Current Balances"
            value={formatINRCompact(summary.balance)}
            icon={WalletIcon}
            accent="#2563eb"
          />
          <StatCard
            title="Ledger Credits"
            value={formatINRCompact(summary.credits)}
            icon={ArrowDownLeft}
            accent="#22c55e"
          />
          <StatCard
            title="Ledger Debits"
            value={formatINRCompact(summary.debits)}
            icon={ArrowUpRight}
            accent="#ef4444"
          />
          <StatCard
            title="Processed Payouts"
            value={formatINRCompact(summary.withdrawals)}
            icon={Banknote}
            accent="#475569"
          />
          <StatCard
            title={`Pending Payouts (${pendingPayoutStats.count})`}
            value={formatINRCompact(pendingPayoutStats.total)}
            icon={Clock}
            accent="#f59e0b"
          />
        </section>
      ) : null}

      <Tabs defaultValue="payouts" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="payouts">Withdrawal Requests ({payouts.length})</TabsTrigger>
            <TabsTrigger value="ledger">Wallet Ledger ({history.length})</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="payouts" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              A withdrawal request reserves its balance. Approval records authorization only; rejecting or cancelling a pending request releases the reservation.
            </p>
            <Select
              value={payoutStatusFilter}
              onValueChange={(v) => {
                setPayoutStatusFilter(v as (typeof PAYOUT_STATUS_FILTERS)[number])
                setPayoutPage(1)
              }}
            >
              <SelectTrigger className="w-[160px]" aria-label="Filter payouts by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYOUT_STATUS_FILTERS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s === 'all' ? 'All Statuses' : s.toUpperCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DataTable
            columns={payoutColumns}
            data={pagedPayouts.items}
            loading={loading}
            error={error}
            onRetry={refetch}
            getRowKey={(p) => p.id}
            emptyTitle="No payout requests"
            emptyDescription="Driver withdrawal requests will appear here."
            pagination={{
              page: pagedPayouts.page,
              totalPages: pagedPayouts.totalPages,
              total: pagedPayouts.total,
              pageSize: PAGE_SIZE,
              onPageChange: setPayoutPage,
            }}
          />
        </TabsContent>

        <TabsContent value="ledger" className="space-y-4">
          <DataTable
            columns={ledgerColumns}
            data={pagedLedger.items}
            loading={loading}
            error={error}
            onRetry={refetch}
            getRowKey={(entry) => entry.id}
            onRowClick={(entry) => {
              setSelectedLedger(entry)
              setLedgerPanelOpen(true)
            }}
            emptyTitle="No wallet ledger entries"
            emptyDescription="Ledger credits and debits will appear here as trips and payouts settle."
            pagination={{
              page: pagedLedger.page,
              totalPages: pagedLedger.totalPages,
              total: pagedLedger.total,
              pageSize: PAGE_SIZE,
              onPageChange: setLedgerPage,
            }}
          />
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(actionMode && selectedPayout)} onOpenChange={(open) => !open && setActionMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionMode === 'approved' ? 'Approve Payout Request' : 'Reject Payout Request'}
            </DialogTitle>
            <DialogDescription>
              {selectedPayout
                ? `${selectedPayout.payout_reference ?? selectedPayout.id} · ${selectedPayout.driver_name || selectedPayout.driver_phone || 'Driver'} · ${formatINR(Number.parseFloat(String(selectedPayout.amount ?? '0')) || 0)}`
                : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            {actionMode === 'approved' ? (
              <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                Approval records Super Admin authorization only. Automated bank payout execution is unavailable until
                verified provider integration is configured; approved payouts are not marked transferred.
              </p>
            ) : null}
            {actionMode === 'rejected' ? (
              <p className="rounded-md border border-destructive/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-destructive">
                Rejecting this payout will atomically refund the reserved amount back to the driver&apos;s wallet.
              </p>
            ) : null}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                {actionMode === 'rejected' ? 'Rejection Reason (required)' : 'Notes (optional)'}
              </label>
              <Input
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
                placeholder={actionMode === 'rejected' ? 'Enter reason for rejecting payout…' : 'Optional review note…'}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setActionMode(null)} disabled={submittingPayout}>
              Cancel
            </Button>
            <Button
              variant={actionMode === 'rejected' ? 'destructive' : 'default'}
              onClick={handleConfirmPayoutAction}
              disabled={submittingPayout}
            >
              {submittingPayout ? 'Updating…' : 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SidePanel
        open={ledgerPanelOpen}
        title={selectedLedger ? `Entry ${selectedLedger.id.slice(0, 8).toUpperCase()}` : 'Ledger entry'}
        onClose={() => setLedgerPanelOpen(false)}
      >
        {selectedLedger ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <span className="text-xs font-medium text-muted-foreground">Amount</span>
              <p
                className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                  selectedLedger.type === 'Debit' || selectedLedger.type === 'Withdrawal'
                    ? 'text-destructive'
                    : 'text-[var(--status-success-text)]'
                }`}
              >
                {selectedLedger.type === 'Debit' || selectedLedger.type === 'Withdrawal' ? '−' : '+'}
                {formatINR(Math.abs(selectedLedger.amount))}
              </p>
            </div>
            <dl className="divide-y divide-border rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Type</dt>
                <dd className="font-medium">{selectedLedger.type}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Description</dt>
                <dd className="text-right font-medium text-foreground">{selectedLedger.description}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Reference</dt>
                <dd className="font-mono text-xs">{selectedLedger.party || '—'}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Balance After</dt>
                <dd className="font-mono text-sm font-semibold tabular-nums">
                  {formatINR(selectedLedger.balance)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <dt className="text-muted-foreground">Timestamp</dt>
                <dd className="text-xs">
                  {selectedLedger.date}, {selectedLedger.time}
                </dd>
              </div>
            </dl>
          </div>
        ) : null}
      </SidePanel>
    </div>
  )
}
