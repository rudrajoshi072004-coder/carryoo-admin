import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Eye, Flag, RefreshCw, Star, X } from 'lucide-react'
import {
  fetchAdminDriverRatings,
  fetchAdminDriverRatingsSummary,
  type AdminDriverRatingItem,
  type AdminDriverRatingsSummary,
} from '../api/services/driverRatings'
import { getApiErrorMessage, isForbidden } from '../api/client'

const PAGE_SIZE = 20

function formatTimestamp(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatBookingState(state: string): string {
  return state ? state.replace(/_/g, ' ') : '—'
}

function renderStars(score: number) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }} aria-label={`${score} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={13}
          fill={star <= score ? '#f59e0b' : 'none'}
          color={star <= score ? '#f59e0b' : '#cbd5e1'}
        />
      ))}
      <span style={{ marginLeft: 4, fontWeight: 600, fontSize: 12, color: '#0f172a' }}>{score}/5</span>
    </span>
  )
}

export default function DriverRatings() {
  const [searchParams, setSearchParams] = useSearchParams()

  const [driverId, setDriverId] = useState(searchParams.get('driver_id') ?? '')
  const [bookingId, setBookingId] = useState(searchParams.get('booking_id') ?? '')
  const [score, setScore] = useState(searchParams.get('score') ?? '')
  const [dateFrom, setDateFrom] = useState(searchParams.get('date_from') ?? '')
  const [dateTo, setDateTo] = useState(searchParams.get('date_to') ?? '')
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<AdminDriverRatingItem[]>([])
  const [count, setCount] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [hasPrev, setHasPrev] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [denied, setDenied] = useState(false)

  const [selected, setSelected] = useState<AdminDriverRatingItem | null>(null)

  const [summary, setSummary] = useState<AdminDriverRatingsSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [summaryError, setSummaryError] = useState<string | null>(null)

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true)
    setSummaryError(null)
    try {
      const res = await fetchAdminDriverRatingsSummary({
        driver_id: driverId || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      })
      setSummary(res)
    } catch (err) {
      if (isForbidden(err)) {
        setSummaryError('You do not have permission to view rating analytics.')
      } else {
        setSummaryError(getApiErrorMessage(err))
      }
      setSummary(null)
    } finally {
      setSummaryLoading(false)
    }
  }, [driverId, dateFrom, dateTo])

  const loadRatings = useCallback(async () => {
    setLoading(true)
    setError(null)
    setDenied(false)
    try {
      const parsedScore = score ? Number.parseInt(score, 10) : undefined
      const res = await fetchAdminDriverRatings({
        page,
        page_size: PAGE_SIZE,
        driver_id: driverId || undefined,
        booking_id: bookingId || undefined,
        score: parsedScore,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      })
      setItems(res.results)
      setCount(res.count)
      setHasNext(Boolean(res.next))
      setHasPrev(Boolean(res.previous) || page > 1)
    } catch (err) {
      if (isForbidden(err)) {
        setDenied(true)
        setError('You do not have permission to view driver rating records.')
      } else {
        setError(getApiErrorMessage(err))
      }
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [page, driverId, bookingId, score, dateFrom, dateTo])

  useEffect(() => {
    void loadRatings()
  }, [loadRatings])

  useEffect(() => {
    void loadSummary()
  }, [loadSummary])

  const syncSearchParams = (next: {
    driver_id: string
    booking_id: string
    score: string
    date_from: string
    date_to: string
  }) => {
    const params: Record<string, string> = {}
    if (next.driver_id.trim()) params.driver_id = next.driver_id.trim()
    if (next.booking_id.trim()) params.booking_id = next.booking_id.trim()
    if (next.score.trim()) params.score = next.score.trim()
    if (next.date_from.trim()) params.date_from = next.date_from.trim()
    if (next.date_to.trim()) params.date_to = next.date_to.trim()
    setSearchParams(params)
  }

  const handleClearFilters = () => {
    setDriverId('')
    setBookingId('')
    setScore('')
    setDateFrom('')
    setDateTo('')
    setPage(1)
    setSearchParams({})
  }

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE))

  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#0f172a' }}>Driver Ratings</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#475569' }}>
            Read-only inspection of customer ratings, tags, and delivery feedback across bookings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void loadRatings()
            void loadSummary()
          }}
          disabled={loading || summaryLoading}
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

      {/* Summary Analytics & 5..1 Distribution */}
      {summaryError ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: 12,
            borderRadius: 10,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            fontSize: 13,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={15} />
            Analytics unavailable: {summaryError}
          </span>
          <button
            type="button"
            onClick={() => void loadSummary()}
            style={{
              padding: '5px 10px',
              borderRadius: 6,
              border: '1px solid #fca5a5',
              background: '#fff',
              color: '#991b1b',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
              gap: 12,
            }}
          >
            <div className="cy-card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                {driverId.trim() ? 'Driver Average Rating' : 'Overall Average Rating'}
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
                {summaryLoading
                  ? 'Loading…'
                  : summary && summary.rating_count > 0
                    ? `${summary.rating_avg} / 5`
                    : 'Not rated yet'}
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                Weighted across eligible ratings
              </div>
            </div>

            <div className="cy-card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: '#64748b' }}>Total Eligible Ratings</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
                {summaryLoading ? 'Loading…' : (summary?.rating_count ?? 0).toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                {score || bookingId ? 'Summary excludes score/booking filters' : 'Matches driver & date filters'}
              </div>
            </div>

            <div className="cy-card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: '#64748b' }}>Rated / Unrated Drivers</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>
                {summaryLoading
                  ? 'Loading…'
                  : `${summary?.rated_driver_count ?? 0} / ${summary?.unrated_driver_count ?? 0}`}
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                Active driver profiles in scope
              </div>
            </div>

            <div className="cy-card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: '#64748b' }}>Low-Rated Drivers</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#b91c1c', marginTop: 4 }}>
                {summaryLoading ? 'Loading…' : (summary?.low_rated_driver_count ?? 0).toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                Below {summary?.low_rating_threshold ?? '3.50'} ★ (excludes unrated)
              </div>
            </div>
          </div>

          <div className="cy-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                {driverId.trim() ? 'Driver Rating Distribution (5★ – 1★)' : 'Platform Rating Distribution (5★ – 1★)'}
              </span>
              {score || bookingId ? (
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  Table filters (score / booking) do not alter summary distribution
                </span>
              ) : null}
            </div>

            {summaryLoading ? (
              <div style={{ fontSize: 13, color: '#64748b', padding: '8px 0' }}>Loading distribution…</div>
            ) : !summary || summary.rating_count === 0 ? (
              <div style={{ fontSize: 13, color: '#64748b', padding: '8px 0' }}>
                No eligible ratings in the selected scope.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(['5', '4', '3', '2', '1'] as const).map((starKey) => {
                  const cnt = summary.score_breakdown[starKey] ?? 0
                  const pct = summary.rating_count > 0 ? Math.round((cnt / summary.rating_count) * 100) : 0
                  return (
                    <div
                      key={starKey}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}
                    >
                      <span style={{ width: 34, display: 'inline-flex', alignItems: 'center', gap: 3, fontWeight: 600, color: '#0f172a' }}>
                        {starKey} <Star size={12} fill="#f59e0b" color="#f59e0b" />
                      </span>
                      <div
                        style={{
                          flex: 1,
                          height: 9,
                          borderRadius: 999,
                          background: '#e2e8f0',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            borderRadius: 999,
                            background: '#2563eb',
                          }}
                        />
                      </div>
                      <span style={{ width: 82, textAlign: 'right', color: '#475569', fontWeight: 500 }}>
                        {pct}% ({cnt})
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Server-side Filters */}
      <div
        style={{
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: 14,
        }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#475569', flex: '1 1 200px' }}>
          Driver ID (UUID)
          <input
            type="text"
            value={driverId}
            placeholder="Filter by driver UUID"
            onChange={(e) => {
              const v = e.target.value
              setDriverId(v)
              setPage(1)
              syncSearchParams({ driver_id: v, booking_id: bookingId, score, date_from: dateFrom, date_to: dateTo })
            }}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#475569', flex: '1 1 200px' }}>
          Booking ID (UUID)
          <input
            type="text"
            value={bookingId}
            placeholder="Filter by booking UUID"
            onChange={(e) => {
              const v = e.target.value
              setBookingId(v)
              setPage(1)
              syncSearchParams({ driver_id: driverId, booking_id: v, score, date_from: dateFrom, date_to: dateTo })
            }}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#475569', minWidth: 130 }}>
          Rating Score
          <select
            value={score}
            onChange={(e) => {
              const v = e.target.value
              setScore(v)
              setPage(1)
              syncSearchParams({ driver_id: driverId, booking_id: bookingId, score: v, date_from: dateFrom, date_to: dateTo })
            }}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
          >
            <option value="">All Scores</option>
            <option value="5">5 Stars</option>
            <option value="4">4 Stars</option>
            <option value="3">3 Stars</option>
            <option value="2">2 Stars</option>
            <option value="1">1 Star</option>
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#475569' }}>
          From Date
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              const v = e.target.value
              setDateFrom(v)
              setPage(1)
              syncSearchParams({ driver_id: driverId, booking_id: bookingId, score, date_from: v, date_to: dateTo })
            }}
            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#475569' }}>
          To Date
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              const v = e.target.value
              setDateTo(v)
              setPage(1)
              syncSearchParams({ driver_id: driverId, booking_id: bookingId, score, date_from: dateFrom, date_to: v })
            }}
            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
          />
        </label>

        <button
          type="button"
          onClick={handleClearFilters}
          style={{
            padding: '8px 12px',
            borderRadius: 8,
            border: '1px solid #cbd5e1',
            background: '#f8fafc',
            color: '#334155',
            fontWeight: 600,
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          Clear
        </button>
      </div>

      {/* Error State */}
      {error ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: 14,
            borderRadius: 10,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            fontSize: 13,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} />
            {error}
          </span>
          {!denied ? (
            <button
              type="button"
              onClick={() => void loadRatings()}
              style={{
                padding: '6px 12px',
                borderRadius: 6,
                border: '1px solid #fca5a5',
                background: '#fff',
                color: '#991b1b',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Ratings Table */}
      <div className="cy-card" style={{ overflowX: 'auto' }}>
        <table className="cy-table" style={{ width: '100%' }}>
          <thead>
            <tr>
              <th>Driver</th>
              <th>Booking Ref</th>
              <th>Rating</th>
              <th>Tags</th>
              <th>Comment</th>
              <th>Submitted At</th>
              <th>Booking Status</th>
              <th>Flag</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>
                  Loading driver ratings…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>
                  No driver ratings match the current filters.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="cy-table__primary">{item.driver.name || 'Driver'}</div>
                    <div className="cy-table__secondary cy-table__mono">{item.driver.display_id}</div>
                  </td>
                  <td className="cy-table__mono">{item.booking_reference}</td>
                  <td>{renderStars(item.score)}</td>
                  <td>
                    {item.tags.length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxWidth: 200 }}>
                        {item.tags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            style={{
                              fontSize: 11,
                              padding: '2px 7px',
                              borderRadius: 999,
                              background: '#eff6ff',
                              color: '#1d4ed8',
                              border: '1px solid #bfdbfe',
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                        {item.tags.length > 2 ? (
                          <span style={{ fontSize: 11, color: '#64748b' }}>+{item.tags.length - 2}</span>
                        ) : null}
                      </div>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>—</span>
                    )}
                  </td>
                  <td style={{ maxWidth: 240 }}>
                    {item.comment ? (
                      <span
                        title={item.comment}
                        style={{
                          display: 'block',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          color: '#334155',
                        }}
                      >
                        {item.comment}
                      </span>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>No comment</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 12, color: '#475569' }}>
                    {formatTimestamp(item.created_at)}
                  </td>
                  <td style={{ textTransform: 'capitalize', fontSize: 12 }}>
                    {formatBookingState(item.booking_state)}
                    {item.booking_is_deleted ? (
                      <span style={{ marginLeft: 6, color: '#b91c1c', fontWeight: 600 }}>(Deleted)</span>
                    ) : null}
                  </td>
                  <td>
                    {item.is_flagged ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 11,
                          fontWeight: 600,
                          color: '#b91c1c',
                          background: '#fef2f2',
                          padding: '2px 8px',
                          borderRadius: 999,
                        }}
                      >
                        <Flag size={11} /> Flagged
                      </span>
                    ) : (
                      <span style={{ fontSize: 12, color: '#64748b' }}>Normal</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => setSelected(item)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '5px 10px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: '#fff',
                        color: '#1d4ed8',
                        fontWeight: 600,
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      <Eye size={13} /> View Details
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <span style={{ fontSize: 13, color: '#475569' }}>
          Total ratings: <strong>{count.toLocaleString('en-IN')}</strong> · Page {page} of {totalPages}
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            disabled={!hasPrev || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              background: '#fff',
              cursor: hasPrev && !loading ? 'pointer' : 'not-allowed',
              opacity: hasPrev && !loading ? 1 : 0.5,
            }}
          >
            Previous
          </button>
          <button
            type="button"
            disabled={!hasNext || loading}
            onClick={() => setPage((p) => p + 1)}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              background: '#fff',
              cursor: hasNext && !loading ? 'pointer' : 'not-allowed',
              opacity: hasNext && !loading ? 1 : 0.5,
            }}
          >
            Next
          </button>
        </div>
      </div>

      {/* Read-only Rating Details Modal */}
      {selected ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rating Details"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 60,
          }}
          onClick={() => setSelected(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 540,
              background: '#fff',
              borderRadius: 14,
              border: '1px solid #e2e8f0',
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0f172a' }}>Rating Details</h2>
              <button
                type="button"
                aria-label="Close rating details"
                onClick={() => setSelected(null)}
                style={{
                  border: 'none',
                  background: '#f1f5f9',
                  borderRadius: 8,
                  padding: 6,
                  cursor: 'pointer',
                  color: '#334155',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, fontSize: 13 }}>
              <div>
                <div style={{ color: '#64748b', fontSize: 12 }}>Driver</div>
                <div style={{ fontWeight: 600, color: '#0f172a' }}>{selected.driver.name || 'Driver'}</div>
                <div className="cy-table__mono" style={{ fontSize: 12, color: '#475569' }}>
                  {selected.driver.display_id}
                </div>
              </div>
              <div>
                <div style={{ color: '#64748b', fontSize: 12 }}>Driver Aggregate</div>
                <div style={{ fontWeight: 600, color: '#0f172a' }}>
                  {selected.driver.rating_count > 0
                    ? `${selected.driver.rating_avg} ★ (${selected.driver.rating_count} ratings)`
                    : 'Not rated yet'}
                </div>
              </div>
              <div>
                <div style={{ color: '#64748b', fontSize: 12 }}>Booking Reference</div>
                <div className="cy-table__mono" style={{ fontWeight: 600, color: '#0f172a' }}>
                  {selected.booking_reference}
                </div>
                <div className="cy-table__mono" style={{ fontSize: 11, color: '#64748b' }}>
                  {selected.booking_id}
                </div>
              </div>
              <div>
                <div style={{ color: '#64748b', fontSize: 12 }}>Booking Status</div>
                <div style={{ fontWeight: 600, color: '#0f172a', textTransform: 'capitalize' }}>
                  {formatBookingState(selected.booking_state)}
                  {selected.booking_is_deleted ? ' (Deleted)' : ''}
                </div>
              </div>
              <div>
                <div style={{ color: '#64748b', fontSize: 12 }}>Rating Score</div>
                <div style={{ marginTop: 2 }}>{renderStars(selected.score)}</div>
              </div>
              <div>
                <div style={{ color: '#64748b', fontSize: 12 }}>Submitted At</div>
                <div style={{ fontWeight: 500, color: '#0f172a' }}>{formatTimestamp(selected.created_at)}</div>
              </div>
              <div>
                <div style={{ color: '#64748b', fontSize: 12 }}>Review Flag Status</div>
                <div style={{ fontWeight: 600, color: selected.is_flagged ? '#b91c1c' : '#334155' }}>
                  {selected.is_flagged ? 'Flagged for review' : 'Normal'}
                </div>
              </div>
            </div>

            <div>
              <div style={{ color: '#64748b', fontSize: 12, marginBottom: 6 }}>Feedback Tags</div>
              {selected.tags.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {selected.tags.map((tag) => (
                    <span
                      key={tag}
                      style={{
                        fontSize: 12,
                        padding: '3px 10px',
                        borderRadius: 999,
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        border: '1px solid #bfdbfe',
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : (
                <span style={{ fontSize: 13, color: '#94a3b8' }}>No tags selected</span>
              )}
            </div>

            <div>
              <div style={{ color: '#64748b', fontSize: 12, marginBottom: 6 }}>Customer Comment</div>
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 13,
                  color: '#0f172a',
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.5,
                }}
              >
                {selected.comment || 'No written comment provided.'}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
