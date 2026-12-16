import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Eye, FileText, RefreshCw } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import {
  fetchGstInvoiceDetail,
  fetchGstInvoicePreviewBlob,
  fetchGstInvoiceQueue,
  generateGstInvoice,
  type GstInvoiceDetail,
  type GstInvoiceQueueItem,
} from '@/api/services/gstInvoices'
import { ConfirmDialog, SidePanel } from '@/components/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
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

const PAGE_SIZE = 20

function invoiceStatusTone(row: GstInvoiceQueueItem): string {
  if (row.ca_approval_pending || row.invoice_status === 'awaiting_ca_approval') return 'warning'
  if (row.invoice_status === 'storage_failed') return 'failed'
  if (row.invoice_status === 'preview_pdf_stored' || row.invoice_status === 'invoice_created') {
    return 'info'
  }
  return 'pending'
}

export default function GstInvoices() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [items, setItems] = useState<GstInvoiceQueueItem[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [bookingStatus, setBookingStatus] = useState('all')
  const [invoiceStatus, setInvoiceStatus] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('booking'))
  const [detail, setDetail] = useState<GstInvoiceDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const [generating, setGenerating] = useState(false)
  const [confirmGenerateOpen, setConfirmGenerateOpen] = useState(false)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [generateMessage, setGenerateMessage] = useState<string | null>(null)

  const loadQueue = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchGstInvoiceQueue({
        page,
        page_size: PAGE_SIZE,
        booking_status: bookingStatus === 'all' ? undefined : bookingStatus,
        invoice_status: invoiceStatus === 'all' ? undefined : invoiceStatus,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        search: search.trim() || undefined,
      })
      setItems(res.results)
      setCount(res.count)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load GST invoice requests.')
    } finally {
      setLoading(false)
    }
  }, [page, bookingStatus, invoiceStatus, dateFrom, dateTo, search])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadQueue()
    }, search ? 250 : 0)
    return () => window.clearTimeout(timer)
  }, [loadQueue, search])

  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      return
    }
    let cancelled = false
    setDetailLoading(true)
    setDetailError(null)
    void fetchGstInvoiceDetail(selectedId)
      .then((res) => {
        if (!cancelled) setDetail(res)
      })
      .catch((err) => {
        if (!cancelled) setDetailError(err instanceof Error ? err.message : 'Failed to load request detail.')
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedId])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
    setPreviewError(null)
  }

  const openPreview = async (bookingId: string) => {
    closePreview()
    setPreviewLoading(true)
    try {
      const blob = await fetchGstInvoicePreviewBlob(bookingId)
      const url = URL.createObjectURL(blob)
      setPreviewUrl(url)
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Failed to load preview PDF.')
    } finally {
      setPreviewLoading(false)
    }
  }

  const selectBooking = useCallback(
    (bookingId: string) => {
      closePreview()
      setGenerateError(null)
      setGenerateMessage(null)
      setSelectedId(bookingId)
      setSearchParams({ booking: bookingId })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setSearchParams],
  )

  const handleGenerate = async (bookingId: string) => {
    if (generating) return
    setGenerating(true)
    setGenerateError(null)
    setGenerateMessage(null)
    try {
      const res = await generateGstInvoice(bookingId)
      if (!res.pdf_stored && res.storage_error) {
        setGenerateError(`Invoice ${res.invoice_number} issued, but PDF storage failed: ${res.storage_error}`)
      } else {
        setGenerateMessage(`Invoice ${res.invoice_number} ready (${res.preview_label}).`)
      }
      const [updatedDetail] = await Promise.all([fetchGstInvoiceDetail(bookingId), loadQueue()])
      setDetail(updatedDetail)
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : 'Failed to generate invoice.')
    } finally {
      setGenerating(false)
    }
  }

  const columns: DataTableColumn<GstInvoiceQueueItem>[] = useMemo(
    () => [
      {
        key: 'booking',
        header: 'Booking',
        render: (row) => (
          <span className="font-mono text-xs font-semibold text-foreground whitespace-nowrap">
            #{row.booking_ref}
          </span>
        ),
      },
      {
        key: 'date',
        header: 'Request Date',
        render: (row) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {new Date(row.booking_date).toLocaleDateString('en-IN')}
          </span>
        ),
      },
      {
        key: 'billing',
        header: 'Billing Name',
        render: (row) => (
          <div>
            <p className="text-xs font-medium text-foreground">
              {row.billing_name || row.customer_name}
            </p>
            <p className="text-[11px] text-muted-foreground">{row.billing_state}</p>
          </div>
        ),
      },
      {
        key: 'gstin',
        header: 'GSTIN',
        render: (row) => (
          <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
            {row.gstin_masked || '—'}
          </span>
        ),
      },
      {
        key: 'booking_payment',
        header: 'Booking / Payment',
        render: (row) => (
          <div className="text-xs">
            <p className="font-medium text-foreground">{row.booking_state}</p>
            <p className="text-[11px] text-muted-foreground">{row.payment_mode}</p>
          </div>
        ),
      },
      {
        key: 'invoice_status',
        header: 'Invoice Status',
        render: (row) => (
          <StatusBadge status={row.invoice_status_label} tone={invoiceStatusTone(row)} />
        ),
      },
      {
        key: 'action',
        header: 'Action',
        align: 'right',
        render: (row) => (
          <Button
            size="sm"
            variant={selectedId === row.booking_id ? 'default' : 'outline'}
            onClick={(e) => {
              e.stopPropagation()
              selectBooking(row.booking_id)
            }}
          >
            Inspect
          </Button>
        ),
      },
    ],
    [selectedId, selectBooking],
  )

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE))

  return (
    <div className="space-y-5">
      <PageHeader
        title="GST Invoice Requests"
        subtitle="Customer GST invoice request queue, billing snapshots, and preview PDF inspection."
        crumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Finance' },
          { label: 'GST Invoices' },
        ]}
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadQueue()} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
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
          placeholder="Search booking ref, phone, billing name…"
          ariaLabel="Search GST invoice requests"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={bookingStatus}
            onValueChange={(v) => {
              setPage(1)
              setBookingStatus(v)
            }}
          >
            <SelectTrigger className="w-[180px]" aria-label="Filter by booking status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All booking statuses</SelectItem>
              <SelectItem value="searching_driver">Searching Driver</SelectItem>
              <SelectItem value="trip_started">Trip Started</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled_by_customer">Cancelled by Customer</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={invoiceStatus}
            onValueChange={(v) => {
              setPage(1)
              setInvoiceStatus(v)
            }}
          >
            <SelectTrigger className="w-[195px]" aria-label="Filter by invoice status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All invoice statuses</SelectItem>
              <SelectItem value="request_received">Request received</SelectItem>
              <SelectItem value="awaiting_eligibility">Awaiting completion / payment</SelectItem>
              <SelectItem value="awaiting_ca_approval">Awaiting CA approval</SelectItem>
              <SelectItem value="invoice_created">Invoice record created</SelectItem>
              <SelectItem value="preview_pdf_stored">Preview PDF stored</SelectItem>
              <SelectItem value="storage_failed">Storage failed</SelectItem>
            </SelectContent>
          </Select>

          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setPage(1)
              setDateFrom(e.target.value)
            }}
            aria-label="Date from"
            className="w-[145px]"
          />
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setPage(1)
              setDateTo(e.target.value)
            }}
            aria-label="Date to"
            className="w-[145px]"
          />
        </div>
      </TableToolbar>

      <DataTable
        data={items}
        columns={columns}
        getRowKey={(r) => r.booking_id}
        loading={loading}
        error={error}
        onRetry={() => void loadQueue()}
        onRowClick={(r) => selectBooking(r.booking_id)}
        emptyTitle="No GST invoice requests"
        emptyDescription="No GST invoice requests match the current filters."
        pagination={{
          page,
          totalPages,
          total: count,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
      />

      <SidePanel
        open={Boolean(selectedId)}
        title={detail ? `GST Request #${detail.booking_ref}` : 'Request Detail'}
        onClose={() => {
          closePreview()
          setSelectedId(null)
          setSearchParams({})
        }}
        width={540}
      >
        {detailLoading ? (
          <p className="text-xs text-muted-foreground">Loading details…</p>
        ) : detailError ? (
          <p className="text-xs text-destructive">{detailError}</p>
        ) : detail ? (
          <div className="space-y-4">
            {detail.ca_approval_pending ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-[var(--status-warning-bg)] p-3 text-xs font-medium text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {detail.ca_blocker_message ||
                    'GST invoice generation is currently blocked pending CA/legal approval.'}
                </span>
              </div>
            ) : null}

            <dl className="divide-y divide-border rounded-xl border border-border bg-card text-xs">
              <div className="flex justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Booking</dt>
                <dd className="font-medium text-foreground">
                  #{detail.booking_ref} ({detail.booking_state} · {detail.payment_mode})
                </dd>
              </div>
              <div className="flex justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Customer Type</dt>
                <dd className="font-medium text-foreground">{detail.billing_snapshot.customer_type}</dd>
              </div>
              <div className="flex justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Business / Legal Name</dt>
                <dd className="text-right font-medium text-foreground">
                  {detail.billing_snapshot.business_name || detail.customer_name}
                </dd>
              </div>
              <div className="flex justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">GSTIN</dt>
                <dd className="font-mono text-foreground">
                  {detail.billing_snapshot.gstin
                    ? `${detail.billing_snapshot.gstin} (${detail.billing_snapshot.gstin_verification_status})`
                    : 'Not supplied'}
                </dd>
              </div>
              <div className="flex justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">State</dt>
                <dd className="text-foreground">
                  {detail.billing_snapshot.state}
                  {detail.billing_snapshot.state_code ? ` (${detail.billing_snapshot.state_code})` : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Billing Email</dt>
                <dd className="text-foreground">{detail.billing_snapshot.billing_email}</dd>
              </div>
              <div className="flex justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <StatusBadge
                    status={detail.invoice_status_label}
                    tone={detail.ca_approval_pending ? 'warning' : 'info'}
                  />
                </dd>
              </div>
            </dl>

            <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs">
              <p className="font-semibold text-muted-foreground">Billing Address</p>
              <p className="mt-1 text-foreground">{detail.billing_snapshot.billing_address}</p>
            </div>

            {detail.can_generate_invoice &&
            user &&
            ['super_admin', 'finance_admin', 'admin', 'ops_admin'].includes(
              String(user.role || '').toLowerCase(),
            ) ? (
              <Button
                className="w-full"
                disabled={generating}
                onClick={() => setConfirmGenerateOpen(true)}
              >
                <FileText className="h-4 w-4" />
                {generating
                  ? 'Generating…'
                  : detail.invoice
                    ? 'Retry PDF Storage'
                    : 'Generate Invoice'}
              </Button>
            ) : detail.generation_blocked_reason && !detail.ca_approval_pending ? (
              <div className="rounded-xl border border-amber-200 bg-[var(--status-warning-bg)] p-3 text-xs text-amber-800">
                {detail.generation_blocked_reason}
              </div>
            ) : null}

            {generateError ? <p className="text-xs text-destructive">{generateError}</p> : null}
            {generateMessage ? (
              <p className="text-xs font-semibold text-emerald-700">{generateMessage}</p>
            ) : null}

            {detail.invoice ? (
              <div className="space-y-2 rounded-xl border border-border bg-card p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    Invoice #{detail.invoice.invoice_number}
                  </span>
                  <StatusBadge status={detail.invoice.preview_label} tone="info" />
                </div>
                <p className="text-muted-foreground">
                  FY: {detail.invoice.financial_year} · SAC: {detail.invoice.sac_code}
                </p>
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px] tabular-nums">
                  <div>
                    <span className="block text-muted-foreground">Taxable</span>
                    <strong>INR {detail.invoice.commission_taxable_value}</strong>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">GST</span>
                    <strong>INR {detail.invoice.commission_gst_amount}</strong>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">Total</span>
                    <strong>INR {detail.invoice.commission_including_gst}</strong>
                  </div>
                </div>
                {detail.invoice.pdf_available ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 w-full"
                    disabled={previewLoading}
                    onClick={() => void openPreview(detail.booking_id)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {previewLoading ? 'Loading preview…' : 'View Stored Preview PDF'}
                  </Button>
                ) : (
                  <p className="text-muted-foreground">Preview PDF not stored yet.</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No invoice record created yet.</p>
            )}

            {previewError ? <p className="text-xs text-destructive">{previewError}</p> : null}

            <div className="space-y-1.5 rounded-xl border border-border bg-card p-3.5 text-xs">
              <p className="font-semibold text-foreground">Email Delivery Tracking</p>
              {detail.email_delivery.blocked_reason ? (
                <p className="font-medium text-amber-800">{detail.email_delivery.blocked_reason}</p>
              ) : null}
              <p>
                <strong>Status:</strong> {detail.email_delivery.status}
              </p>
              <p>
                <strong>Recipient:</strong> {detail.email_delivery.recipient_email_masked || '—'}
              </p>
              <p>
                <strong>Attempts:</strong> {detail.email_delivery.attempt_count}
              </p>
              <p>
                <strong>Sent At:</strong>{' '}
                {detail.email_delivery.sent_at
                  ? new Date(detail.email_delivery.sent_at).toLocaleString()
                  : '—'}
              </p>
              {detail.email_delivery.failure_message && !detail.email_delivery.blocked_reason ? (
                <p className="text-destructive">
                  <strong>Failure:</strong> {detail.email_delivery.failure_message}
                </p>
              ) : null}
            </div>

            {detail.audit_events.length > 0 ? (
              <div className="space-y-1.5 text-xs">
                <p className="font-semibold text-foreground">Audit Trail</p>
                <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                  {detail.audit_events.map((evt) => (
                    <li key={evt.id}>
                      {evt.event_type} ({evt.request_status}) —{' '}
                      {new Date(evt.created_at).toLocaleString()}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </SidePanel>

      <ConfirmDialog
        open={confirmGenerateOpen}
        title={detail?.invoice ? 'Retry Preview PDF Storage?' : 'Generate Preview Invoice?'}
        description={
          detail
            ? `Proceed with ${detail.invoice ? 'retrying PDF storage' : 'generating a preview invoice'} for booking #${detail.booking_ref}?`
            : ''
        }
        confirmLabel={detail?.invoice ? 'Retry Storage' : 'Generate'}
        loading={generating}
        onConfirm={async () => {
          if (detail) await handleGenerate(detail.booking_id)
        }}
        onClose={() => setConfirmGenerateOpen(false)}
      />

      <Dialog open={Boolean(previewUrl)} onOpenChange={(next) => (!next ? closePreview() : undefined)}>
        <DialogContent className="max-w-4xl gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b border-border bg-[var(--status-danger-bg)] px-5 py-3 pr-12">
            <DialogTitle className="text-xs font-bold uppercase tracking-wider text-destructive">
              PREVIEW — NOT A TAX INVOICE
            </DialogTitle>
            <DialogDescription className="sr-only">
              Authenticated GST invoice preview PDF
            </DialogDescription>
          </DialogHeader>
          {previewUrl ? (
            <iframe
              title="GST Invoice Preview PDF"
              src={previewUrl}
              className="h-[75vh] w-full border-none bg-white"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
