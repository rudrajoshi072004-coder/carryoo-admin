import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Eye, FileText, RefreshCw, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  fetchGstInvoiceDetail,
  fetchGstInvoicePreviewBlob,
  fetchGstInvoiceQueue,
  generateGstInvoice,
  type GstInvoiceDetail,
  type GstInvoiceQueueItem,
} from '../api/services/gstInvoices'

export default function GstInvoices() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [items, setItems] = useState<GstInvoiceQueueItem[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [bookingStatus, setBookingStatus] = useState('')
  const [invoiceStatus, setInvoiceStatus] = useState('')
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
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [generateMessage, setGenerateMessage] = useState<string | null>(null)

  const loadQueue = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchGstInvoiceQueue({
        page,
        page_size: 20,
        booking_status: bookingStatus || undefined,
        invoice_status: invoiceStatus || undefined,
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
  }

  useEffect(() => {
    void loadQueue()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, bookingStatus, invoiceStatus, dateFrom, dateTo])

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

  const selectBooking = (bookingId: string) => {
    closePreview()
    setGenerateError(null)
    setGenerateMessage(null)
    setSelectedId(bookingId)
    setSearchParams({ booking: bookingId })
  }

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

  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#0f172a' }}>GST Invoice Requests</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#475569' }}>
            Customer GST invoice request queue, billing snapshots, and preview PDF inspection.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadQueue()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            borderRadius: 8,
            border: '1px solid #cbd5e1',
            background: '#fff',
            color: '#0f172a',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          padding: 14,
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
        }}
      >
        <input
          type="text"
          placeholder="Search booking ref, phone, billing name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              setPage(1)
              void loadQueue()
            }
          }}
          style={{ flex: '1 1 220px', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
        />
        <select
          value={bookingStatus}
          onChange={(e) => {
            setPage(1)
            setBookingStatus(e.target.value)
          }}
          style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
        >
          <option value="">All booking statuses</option>
          <option value="searching_driver">Searching Driver</option>
          <option value="trip_started">Trip Started</option>
          <option value="completed">Completed</option>
          <option value="cancelled_by_customer">Cancelled by Customer</option>
        </select>
        <select
          value={invoiceStatus}
          onChange={(e) => {
            setPage(1)
            setInvoiceStatus(e.target.value)
          }}
          style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
        >
          <option value="">All invoice statuses</option>
          <option value="request_received">Request received</option>
          <option value="awaiting_eligibility">Awaiting completion / payment</option>
          <option value="awaiting_ca_approval">Awaiting CA approval</option>
          <option value="invoice_created">Invoice record created</option>
          <option value="preview_pdf_stored">Preview PDF stored</option>
          <option value="storage_failed">Storage failed</option>
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setPage(1)
            setDateFrom(e.target.value)
          }}
          style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setPage(1)
            setDateTo(e.target.value)
          }}
          style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
        />
      </div>

      {error ? (
        <div style={{ padding: 12, borderRadius: 8, background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca' }}>
          {error}
        </div>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: selectedId ? '1.3fr 1fr' : '1fr', gap: 16, alignItems: 'start' }}>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 24, color: '#64748b' }}>Loading GST invoice requests...</div>
          ) : items.length === 0 ? (
            <div style={{ padding: 24, color: '#64748b' }}>No GST invoice requests match the current filters.</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '10px 12px' }}>Booking</th>
                  <th style={{ padding: '10px 12px' }}>Request Date</th>
                  <th style={{ padding: '10px 12px' }}>Billing Name</th>
                  <th style={{ padding: '10px 12px' }}>GSTIN</th>
                  <th style={{ padding: '10px 12px' }}>Booking / Payment</th>
                  <th style={{ padding: '10px 12px' }}>Invoice Status</th>
                  <th style={{ padding: '10px 12px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => {
                  const awaiting = row.ca_approval_pending || row.invoice_status === 'awaiting_ca_approval'
                  return (
                    <tr
                      key={row.booking_id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        background: selectedId === row.booking_id ? '#eff6ff' : '#fff',
                      }}
                    >
                      <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0f172a' }}>#{row.booking_ref}</td>
                      <td style={{ padding: '10px 12px', color: '#475569' }}>
                        {new Date(row.booking_date).toLocaleDateString()}
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{row.billing_name || row.customer_name}</div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{row.billing_state}</div>
                      </td>
                      <td style={{ padding: '10px 12px', fontFamily: 'monospace' }}>
                        {row.gstin_masked || '—'}
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div>{row.booking_state}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{row.payment_mode}</div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 600,
                            background: awaiting ? '#fef3c7' : '#dbeafe',
                            color: awaiting ? '#92400e' : '#1e40af',
                          }}
                        >
                          {row.invoice_status_label}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <button
                          type="button"
                          onClick={() => selectBooking(row.booking_id)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 6,
                            border: '1px solid #2563eb',
                            background: '#2563eb',
                            color: '#fff',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '10px 14px',
              borderTop: '1px solid #e2e8f0',
              fontSize: 12,
              color: '#475569',
            }}
          >
            <span>Total requests: {count}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff' }}
              >
                Prev
              </button>
              <span>Page {page}</span>
              <button
                type="button"
                disabled={page * 20 >= count}
                onClick={() => setPage((p) => p + 1)}
                style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff' }}
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {selectedId ? (
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileText size={16} /> Request Detail
              </h2>
              <button
                type="button"
                onClick={() => {
                  closePreview()
                  setSelectedId(null)
                  setSearchParams({})
                }}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            {detailLoading ? (
              <div style={{ color: '#64748b' }}>Loading details...</div>
            ) : detailError ? (
              <div style={{ color: '#991b1b' }}>{detailError}</div>
            ) : detail ? (
              <>
                {detail.ca_approval_pending ? (
                  <div
                    style={{
                      display: 'flex',
                      gap: 8,
                      alignItems: 'flex-start',
                      padding: 10,
                      borderRadius: 8,
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      color: '#92400e',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{detail.ca_blocker_message || 'GST invoice generation is currently blocked pending CA/legal approval.'}</span>
                  </div>
                ) : null}

                <div style={{ fontSize: 13, display: 'grid', gap: 6 }}>
                  <div><strong>Booking:</strong> #{detail.booking_ref} ({detail.booking_state} · {detail.payment_mode})</div>
                  <div><strong>Customer Type:</strong> {detail.billing_snapshot.customer_type}</div>
                  <div><strong>Business / Legal Name:</strong> {detail.billing_snapshot.business_name || detail.customer_name}</div>
                  <div>
                    <strong>GSTIN:</strong>{' '}
                    {detail.billing_snapshot.gstin
                      ? `${detail.billing_snapshot.gstin} (${detail.billing_snapshot.gstin_verification_status})`
                      : 'Not supplied'}
                  </div>
                  <div><strong>Billing Address:</strong> {detail.billing_snapshot.billing_address}</div>
                  <div>
                    <strong>State:</strong> {detail.billing_snapshot.state}
                    {detail.billing_snapshot.state_code ? ` (${detail.billing_snapshot.state_code})` : ''}
                  </div>
                  <div><strong>Billing Email:</strong> {detail.billing_snapshot.billing_email}</div>
                  <div><strong>Status:</strong> {detail.invoice_status_label}</div>
                </div>

                {detail.can_generate_invoice &&
                user &&
                ['super_admin', 'finance_admin', 'admin', 'ops_admin'].includes(
                  String(user.role || '').toLowerCase()
                ) ? (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void handleGenerate(detail.booking_id)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 8,
                      border: 'none',
                      background: generating ? '#94a3b8' : '#2563eb',
                      color: '#fff',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: generating ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {generating
                      ? 'Generating...'
                      : detail.invoice
                        ? 'Retry PDF Storage'
                        : 'Generate Invoice'}
                  </button>
                ) : detail.generation_blocked_reason && !detail.ca_approval_pending ? (
                  <div style={{ fontSize: 12, color: '#92400e', background: '#fffbeb', padding: 8, borderRadius: 6, border: '1px solid #fde68a' }}>
                    {detail.generation_blocked_reason}
                  </div>
                ) : null}

                {generateError ? <div style={{ color: '#991b1b', fontSize: 12 }}>{generateError}</div> : null}
                {generateMessage ? <div style={{ color: '#166534', fontSize: 12, fontWeight: 600 }}>{generateMessage}</div> : null}

                {detail.invoice ? (
                  <div style={{ padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 12, display: 'grid', gap: 4 }}>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>
                      Invoice #{detail.invoice.invoice_number} ({detail.invoice.preview_label})
                    </div>
                    <div>FY: {detail.invoice.financial_year} · SAC: {detail.invoice.sac_code}</div>
                    <div>Commission (incl. GST): INR {detail.invoice.commission_including_gst}</div>
                    <div>Taxable: INR {detail.invoice.commission_taxable_value} · GST: INR {detail.invoice.commission_gst_amount}</div>
                    {detail.invoice.pdf_available ? (
                      <button
                        type="button"
                        onClick={() => void openPreview(detail.booking_id)}
                        disabled={previewLoading}
                        style={{
                          marginTop: 6,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          padding: '7px 12px',
                          borderRadius: 6,
                          border: 'none',
                          background: '#0f172a',
                          color: '#fff',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <Eye size={14} /> {previewLoading ? 'Loading preview...' : 'View Stored Preview PDF'}
                      </button>
                    ) : (
                      <div style={{ color: '#64748b', marginTop: 4 }}>Preview PDF not stored yet.</div>
                    )}
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: '#64748b' }}>No invoice record created yet.</div>
                )}

                {previewError ? <div style={{ color: '#991b1b', fontSize: 12 }}>{previewError}</div> : null}

                <div style={{ padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 12, display: 'grid', gap: 4 }}>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>Email Delivery Tracking</div>
                  {detail.email_delivery.blocked_reason ? (
                    <div style={{ color: '#92400e', fontWeight: 600 }}>
                      {detail.email_delivery.blocked_reason}
                    </div>
                  ) : null}
                  <div><strong>Status:</strong> {detail.email_delivery.status}</div>
                  <div><strong>Recipient:</strong> {detail.email_delivery.recipient_email_masked || '—'}</div>
                  <div><strong>Attempts:</strong> {detail.email_delivery.attempt_count}</div>
                  <div>
                    <strong>Last Attempt:</strong>{' '}
                    {detail.email_delivery.last_attempted_at
                      ? new Date(detail.email_delivery.last_attempted_at).toLocaleString()
                      : '—'}
                  </div>
                  <div>
                    <strong>Sent At:</strong>{' '}
                    {detail.email_delivery.sent_at
                      ? new Date(detail.email_delivery.sent_at).toLocaleString()
                      : '—'}
                  </div>
                  {detail.email_delivery.failure_message && !detail.email_delivery.blocked_reason ? (
                    <div style={{ color: '#991b1b' }}>
                      <strong>Failure:</strong> {detail.email_delivery.failure_message}
                    </div>
                  ) : null}
                </div>

                {previewUrl ? (
                  <div style={{ border: '1px solid #cbd5e1', borderRadius: 8, overflow: 'hidden' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '6px 10px',
                        background: '#fef2f2',
                        color: '#991b1b',
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      <span>PREVIEW — NOT A TAX INVOICE</span>
                      <button type="button" onClick={closePreview} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#991b1b' }}>
                        Close
                      </button>
                    </div>
                    <iframe title="GST Invoice Preview PDF" src={previewUrl} style={{ width: '100%', height: 380, border: 'none' }} />
                  </div>
                ) : null}

                {detail.audit_events.length > 0 ? (
                  <div style={{ fontSize: 12 }}>
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>Audit Trail</div>
                    <ul style={{ margin: 0, paddingLeft: 16, display: 'grid', gap: 3, color: '#475569' }}>
                      {detail.audit_events.map((evt) => (
                        <li key={evt.id}>
                          {evt.event_type} ({evt.request_status}) — {new Date(evt.created_at).toLocaleString()}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
