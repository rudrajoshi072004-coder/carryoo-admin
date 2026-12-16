import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Eye, Flag, RefreshCw, Star } from 'lucide-react'
import {
  fetchAdminDriverRatings,
  fetchAdminDriverRatingsSummary,
  type AdminDriverRatingItem,
  type AdminDriverRatingsSummary,
} from '@/api/services/driverRatings'
import { getApiErrorMessage, isForbidden } from '@/api/client'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
    <span className="inline-flex items-center gap-0.5" aria-label={`${score} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={13}
          fill={star <= score ? '#f59e0b' : 'none'}
          color={star <= score ? '#f59e0b' : '#cbd5e1'}
        />
      ))}
      <span className="ml-1 text-xs font-semibold tabular-nums text-foreground">{score}/5</span>
    </span>
  )
}

export default function DriverRatings() {
  const [searchParams, setSearchParams] = useSearchParams()

  const [driverId, setDriverId] = useState(searchParams.get('driver_id') ?? '')
  const [bookingId, setBookingId] = useState(searchParams.get('booking_id') ?? '')
  const [score, setScore] = useState(searchParams.get('score') ?? 'all')
  const [dateFrom, setDateFrom] = useState(searchParams.get('date_from') ?? '')
  const [dateTo, setDateTo] = useState(searchParams.get('date_to') ?? '')
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<AdminDriverRatingItem[]>([])
  const [count, setCount] = useState(0)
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
      const parsedScore = score && score !== 'all' ? Number.parseInt(score, 10) : undefined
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
    if (next.score && next.score !== 'all') params.score = next.score.trim()
    if (next.date_from.trim()) params.date_from = next.date_from.trim()
    if (next.date_to.trim()) params.date_to = next.date_to.trim()
    setSearchParams(params)
  }

  const handleClearFilters = () => {
    setDriverId('')
    setBookingId('')
    setScore('all')
    setDateFrom('')
    setDateTo('')
    setPage(1)
    setSearchParams({})
  }

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE))

  const columns: DataTableColumn<AdminDriverRatingItem>[] = useMemo(
    () => [
      {
        key: 'driver',
        header: 'Driver',
        render: (item) => (
          <div>
            <p className="text-xs font-medium text-foreground">{item.driver.name || 'Driver'}</p>
            <p className="font-mono text-[11px] text-muted-foreground">{item.driver.display_id}</p>
          </div>
        ),
      },
      {
        key: 'booking_ref',
        header: 'Booking Ref',
        render: (item) => (
          <span className="font-mono text-xs text-foreground whitespace-nowrap">
            {item.booking_reference}
          </span>
        ),
      },
      {
        key: 'rating',
        header: 'Rating',
        render: (item) => renderStars(item.score),
      },
      {
        key: 'tags',
        header: 'Tags',
        render: (item) =>
          item.tags.length > 0 ? (
            <div className="flex max-w-[200px] flex-wrap gap-1">
              {item.tags.slice(0, 2).map((tag) => (
                <Badge key={tag} variant="info" className="text-[11px]">
                  {tag}
                </Badge>
              ))}
              {item.tags.length > 2 ? (
                <span className="text-[11px] text-muted-foreground">+{item.tags.length - 2}</span>
              ) : null}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          ),
      },
      {
        key: 'comment',
        header: 'Comment',
        render: (item) =>
          item.comment ? (
            <p className="max-w-[220px] truncate text-xs text-foreground" title={item.comment}>
              {item.comment}
            </p>
          ) : (
            <span className="text-xs text-muted-foreground">No comment</span>
          ),
      },
      {
        key: 'submitted',
        header: 'Submitted At',
        render: (item) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatTimestamp(item.created_at)}
          </span>
        ),
      },
      {
        key: 'booking_status',
        header: 'Booking Status',
        render: (item) => (
          <div className="flex items-center gap-1.5 text-xs capitalize">
            <span>{formatBookingState(item.booking_state)}</span>
            {item.booking_is_deleted ? (
              <Badge variant="destructive" className="text-[10px]">
                Deleted
              </Badge>
            ) : null}
          </div>
        ),
      },
      {
        key: 'flag',
        header: 'Flag',
        render: (item) =>
          item.is_flagged ? (
            <StatusBadge status="Flagged" tone="failed" />
          ) : (
            <span className="text-xs text-muted-foreground">Normal</span>
          ),
      },
      {
        key: 'action',
        header: 'Action',
        align: 'right',
        render: (item) => (
          <Button
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              setSelected(item)
            }}
          >
            <Eye className="h-3.5 w-3.5" />
            Details
          </Button>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Driver Ratings"
        subtitle="Read-only inspection of customer ratings, tags, and delivery feedback across bookings."
        crumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Fleet & Users' },
          { label: 'Driver Ratings' },
        ]}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void loadRatings()
              void loadSummary()
            }}
            disabled={loading || summaryLoading}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {summaryError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-[var(--status-danger-bg)] p-3 text-xs text-destructive">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Analytics unavailable: {summaryError}
          </span>
          <Button variant="outline" size="sm" onClick={() => void loadSummary()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4 pt-4">
                <p className="text-xs text-muted-foreground">
                  {driverId.trim() ? 'Driver Average Rating' : 'Overall Average Rating'}
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                  {summaryLoading
                    ? 'Loading…'
                    : summary && summary.rating_count > 0
                      ? `${summary.rating_avg} / 5`
                      : 'Not rated yet'}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Weighted across eligible ratings
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 pt-4">
                <p className="text-xs text-muted-foreground">Total Eligible Ratings</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                  {summaryLoading ? 'Loading…' : (summary?.rating_count ?? 0).toLocaleString('en-IN')}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {score !== 'all' || bookingId
                    ? 'Summary excludes score/booking filters'
                    : 'Matches driver & date filters'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 pt-4">
                <p className="text-xs text-muted-foreground">Rated / Unrated Drivers</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                  {summaryLoading
                    ? 'Loading…'
                    : `${summary?.rated_driver_count ?? 0} / ${summary?.unrated_driver_count ?? 0}`}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Active driver profiles in scope
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 pt-4">
                <p className="text-xs text-muted-foreground">Low-Rated Drivers</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-destructive">
                  {summaryLoading
                    ? 'Loading…'
                    : (summary?.low_rated_driver_count ?? 0).toLocaleString('en-IN')}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Below {summary?.low_rating_threshold ?? '3.50'} ★ (excludes unrated)
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm">
                {driverId.trim()
                  ? 'Driver Rating Distribution (5★ – 1★)'
                  : 'Platform Rating Distribution (5★ – 1★)'}
              </CardTitle>
              {score !== 'all' || bookingId ? (
                <span className="text-[11px] text-muted-foreground">
                  Table filters (score / booking) do not alter summary distribution
                </span>
              ) : null}
            </CardHeader>
            <CardContent>
              {summaryLoading ? (
                <p className="text-xs text-muted-foreground">Loading distribution…</p>
              ) : !summary || summary.rating_count === 0 ? (
                <p className="text-xs text-muted-foreground">No eligible ratings in the selected scope.</p>
              ) : (
                <div className="space-y-2">
                  {(['5', '4', '3', '2', '1'] as const).map((starKey) => {
                    const cnt = summary.score_breakdown[starKey] ?? 0
                    const pct =
                      summary.rating_count > 0 ? Math.round((cnt / summary.rating_count) * 100) : 0
                    return (
                      <div key={starKey} className="flex items-center gap-3 text-xs">
                        <span className="inline-flex w-9 items-center gap-1 font-semibold text-foreground">
                          {starKey} <Star size={12} fill="#f59e0b" color="#f59e0b" />
                        </span>
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-20 text-right font-medium tabular-nums text-muted-foreground">
                          {pct}% ({cnt})
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <TableToolbar>
        <Input
          value={driverId}
          placeholder="Filter by driver UUID"
          aria-label="Filter by driver UUID"
          onChange={(e) => {
            const v = e.target.value
            setDriverId(v)
            setPage(1)
            syncSearchParams({
              driver_id: v,
              booking_id: bookingId,
              score,
              date_from: dateFrom,
              date_to: dateTo,
            })
          }}
          className="w-[210px]"
        />
        <Input
          value={bookingId}
          placeholder="Filter by booking UUID"
          aria-label="Filter by booking UUID"
          onChange={(e) => {
            const v = e.target.value
            setBookingId(v)
            setPage(1)
            syncSearchParams({
              driver_id: driverId,
              booking_id: v,
              score,
              date_from: dateFrom,
              date_to: dateTo,
            })
          }}
          className="w-[210px]"
        />
        <Select
          value={score}
          onValueChange={(v) => {
            setScore(v)
            setPage(1)
            syncSearchParams({
              driver_id: driverId,
              booking_id: bookingId,
              score: v,
              date_from: dateFrom,
              date_to: dateTo,
            })
          }}
        >
          <SelectTrigger className="w-[135px]" aria-label="Filter by rating score">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Scores</SelectItem>
            <SelectItem value="5">5 Stars</SelectItem>
            <SelectItem value="4">4 Stars</SelectItem>
            <SelectItem value="3">3 Stars</SelectItem>
            <SelectItem value="2">2 Stars</SelectItem>
            <SelectItem value="1">1 Star</SelectItem>
          </SelectContent>
        </Select>
        <Input
          type="date"
          value={dateFrom}
          aria-label="From date"
          onChange={(e) => {
            const v = e.target.value
            setDateFrom(v)
            setPage(1)
            syncSearchParams({
              driver_id: driverId,
              booking_id: bookingId,
              score,
              date_from: v,
              date_to: dateTo,
            })
          }}
          className="w-[145px]"
        />
        <Input
          type="date"
          value={dateTo}
          aria-label="To date"
          onChange={(e) => {
            const v = e.target.value
            setDateTo(v)
            setPage(1)
            syncSearchParams({
              driver_id: driverId,
              booking_id: bookingId,
              score,
              date_from: dateFrom,
              date_to: v,
            })
          }}
          className="w-[145px]"
        />
        <Button variant="outline" size="sm" onClick={handleClearFilters}>
          Clear
        </Button>
      </TableToolbar>

      <DataTable
        data={items}
        columns={columns}
        getRowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={!denied ? () => void loadRatings() : undefined}
        onRowClick={(r) => setSelected(r)}
        emptyTitle="No driver ratings"
        emptyDescription="No driver ratings match the current filters."
        pagination={{
          page,
          totalPages,
          total: count,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
      />

      <Dialog open={Boolean(selected)} onOpenChange={(next) => (!next ? setSelected(null) : undefined)}>
        <DialogContent className="max-w-lg">
          {selected ? (
            <>
              <DialogHeader>
                <DialogTitle>Rating Details</DialogTitle>
                <DialogDescription>
                  Read-only customer feedback for booking {selected.booking_reference}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-muted-foreground">Driver</p>
                  <p className="font-semibold text-foreground">{selected.driver.name || 'Driver'}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {selected.driver.display_id}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Driver Aggregate</p>
                  <p className="font-semibold text-foreground">
                    {selected.driver.rating_count > 0
                      ? `${selected.driver.rating_avg} ★ (${selected.driver.rating_count} ratings)`
                      : 'Not rated yet'}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Booking Reference</p>
                  <p className="font-mono font-semibold text-foreground">{selected.booking_reference}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{selected.booking_id}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Booking Status</p>
                  <p className="font-semibold capitalize text-foreground">
                    {formatBookingState(selected.booking_state)}
                    {selected.booking_is_deleted ? ' (Deleted)' : ''}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Rating Score</p>
                  <div className="mt-1">{renderStars(selected.score)}</div>
                </div>
                <div>
                  <p className="text-muted-foreground">Submitted At</p>
                  <p className="font-medium text-foreground">{formatTimestamp(selected.created_at)}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-muted-foreground">Review Flag Status</p>
                  <div className="mt-1 flex items-center gap-1.5">
                    {selected.is_flagged ? (
                      <Badge variant="destructive" className="gap-1">
                        <Flag className="h-3 w-3" /> Flagged for review
                      </Badge>
                    ) : (
                      <span className="font-medium text-foreground">Normal</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">Feedback Tags</p>
                {selected.tags.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selected.tags.map((tag) => (
                      <Badge key={tag} variant="info">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No tags selected</p>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">Customer Comment</p>
                <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-foreground whitespace-pre-wrap">
                  {selected.comment || 'No written comment provided.'}
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
