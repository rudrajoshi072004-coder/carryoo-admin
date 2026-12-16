import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Download,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Percent,
  Receipt,
  RefreshCw,
  Route,
  Truck,
  Users,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/context/AuthContext'
import { useAdminLanguage } from '@/i18n/LanguageContext'
import {
  downloadReportJob,
  fetchReportsMeta,
  generateReportJob,
  listReportJobs,
  type BackendDatePreset,
  type BackendReportFormat,
  type BackendReportType,
  type ReportJobRecord,
} from '@/api/services/reports'

const PAGE_SIZE = 10

const REPORT_META: Record<
  BackendReportType,
  { label: string; description: string; icon: typeof FileText }
> = {
  revenue: {
    label: 'Revenue',
    description: 'Gross trip fares, online/cash collections, refunds, tolls, and platform commission.',
    icon: IndianRupee,
  },
  drivers: {
    label: 'Drivers',
    description: 'Driver onboarding, KYC status, trip counts, ratings, and authorized earnings.',
    icon: Truck,
  },
  customers: {
    label: 'Customers',
    description: 'Customer registration, account status, booking counts, and authorized spend.',
    icon: Users,
  },
  trips: {
    label: 'Trips',
    description: 'Booking details, routes, distances, fares, payment settlement, and cancellations.',
    icon: Route,
  },
  wallet: {
    label: 'Wallet',
    description: 'Authoritative driver wallet opening/closing balances, credits, debits, and payouts.',
    icon: Wallet,
  },
  taxes: {
    label: 'Taxes',
    description: 'Persisted GST invoice records, taxable commission, CGST/SGST/IGST, and totals.',
    icon: Receipt,
  },
  commission: {
    label: 'Commission',
    description: 'Historical recorded fares, commission rates, platform share, and offer discounts.',
    icon: Percent,
  },
}

const DATE_PRESET_LABELS: Record<BackendDatePreset, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  last_7_days: 'Last 7 days',
  last_30_days: 'Last 30 days',
  this_month: 'This month',
  last_month: 'Last month',
  custom: 'Custom range',
}

const FORMAT_LABELS: Record<BackendReportFormat, string> = {
  xlsx: 'Excel (.xlsx)',
  csv: 'CSV (.csv)',
  pdf: 'PDF (.pdf)',
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

function formatRange(snapshot: Record<string, string>): string {
  if (snapshot.start_date && snapshot.end_date) {
    return `${snapshot.start_date} → ${snapshot.end_date} (IST)`
  }
  return snapshot.date_preset ? DATE_PRESET_LABELS[snapshot.date_preset as BackendDatePreset] ?? snapshot.date_preset : '—'
}

export default function Reports() {
  const { t } = useAdminLanguage()
  const { hasPermission } = useAuth()
  const canExport = hasPermission('reports.export')

  const [meta, setMeta] = useState<{
    authorized_types: BackendReportType[]
    cities: string[]
    vehicle_categories: Array<{ id: string; name: string }>
  } | null>(null)
  const [jobs, setJobs] = useState<ReportJobRecord[]>([])
  const [totalJobs, setTotalJobs] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedType, setSelectedType] = useState<BackendReportType>('drivers')
  const [datePreset, setDatePreset] = useState<BackendDatePreset>('last_30_days')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [city, setCity] = useState('all')
  const [categoryId, setCategoryId] = useState('all')
  const [paymentMethod, setPaymentMethod] = useState('all')
  const [format, setFormat] = useState<BackendReportFormat>('xlsx')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [generating, setGenerating] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [metaRes, listRes] = await Promise.all([
        fetchReportsMeta(),
        listReportJobs({
          page,
          page_size: PAGE_SIZE,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          search: search.trim() || undefined,
        }),
      ])
      setMeta(metaRes)
      if (metaRes.authorized_types.length > 0) {
        setSelectedType((prev) =>
          metaRes.authorized_types.includes(prev) ? prev : metaRes.authorized_types[0],
        )
      }
      setJobs(listRes.results)
      setTotalJobs(listRes.count)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Unable to load reports.'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }, [page, search, statusFilter])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const authorizedTypes = useMemo(() => meta?.authorized_types ?? [], [meta])
  const totalPages = Math.max(1, Math.ceil(totalJobs / PAGE_SIZE))

  const handleGenerate = async () => {
    if (generating || !canExport) return
    if (datePreset === 'custom' && (!startDate || !endDate)) {
      toast.error('Select both start and end dates for custom range.')
      return
    }
    setGenerating(true)
    try {
      const created = await generateReportJob({
        report_type: selectedType,
        file_format: format,
        date_preset: datePreset,
        start_date: datePreset === 'custom' ? startDate : undefined,
        end_date: datePreset === 'custom' ? endDate : undefined,
        city: city !== 'all' ? city : undefined,
        vehicle_category_id: categoryId !== 'all' ? categoryId : undefined,
        payment_method: paymentMethod !== 'all' ? paymentMethod : undefined,
      })
      toast.success('Report generated', {
        description: `${created.report_code} (${created.record_count} records · ${formatBytes(created.file_size_bytes)})`,
      })
      setPage(1)
      await loadData()
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Report generation failed.'
      toast.error('Report generation failed', { description: msg })
      await loadData()
    } finally {
      setGenerating(false)
    }
  }

  const handleDownload = useCallback(
    async (job: ReportJobRecord) => {
      if (job.status !== 'completed' || downloadingId) return
      setDownloadingId(job.id)
      try {
        const fname = await downloadReportJob(
          job.id,
          job.filename || `${job.report_code}.${job.file_format}`,
        )
        toast.success('Download complete', { description: fname })
      } catch (err: unknown) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Download failed.'
        toast.error('Download failed', { description: msg })
      } finally {
        setDownloadingId(null)
      }
    },
    [downloadingId],
  )

  const handleRetry = useCallback(
    async (job: ReportJobRecord) => {
      if (generating || !canExport) return
      const snap = job.filter_snapshot ?? {}
      setGenerating(true)
      try {
        const created = await generateReportJob({
          report_type: job.report_type,
          file_format: job.file_format,
          date_preset: (snap.date_preset as BackendDatePreset) || 'last_30_days',
          start_date: snap.start_date || undefined,
          end_date: snap.end_date || undefined,
          city: snap.city || undefined,
          vehicle_category_id: snap.vehicle_category_id || undefined,
          payment_method: snap.payment_method || undefined,
        })
        toast.success('Report regenerated', { description: created.report_code })
        await loadData()
      } catch (err: unknown) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Retry failed.'
        toast.error('Retry failed', { description: msg })
      } finally {
        setGenerating(false)
      }
    },
    [canExport, generating, loadData],
  )

  const columns: DataTableColumn<ReportJobRecord>[] = useMemo(
    () => [
      {
        key: 'code',
        header: 'Report ID',
        render: (r) => (
          <span className="font-mono text-xs font-medium text-foreground whitespace-nowrap">
            {r.report_code}
          </span>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        render: (r) => (
          <span className="text-xs font-medium text-foreground">
            {REPORT_META[r.report_type]?.label ?? r.report_type}
          </span>
        ),
      },
      {
        key: 'range',
        header: 'Reporting Period',
        render: (r) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatRange(r.filter_snapshot ?? {})}
          </span>
        ),
      },
      {
        key: 'format',
        header: 'Format',
        render: (r) => <Badge variant="outline">{r.file_format.toUpperCase()}</Badge>,
      },
      {
        key: 'generated',
        header: 'Generated',
        render: (r) => (
          <div className="text-xs whitespace-nowrap">
            <p className="text-foreground">{formatDateTime(r.completed_at || r.created_at)}</p>
            <p className="text-[11px] text-muted-foreground">{r.requested_by}</p>
          </div>
        ),
      },
      {
        key: 'records',
        header: 'Records',
        align: 'right',
        render: (r) => (
          <span className="font-mono text-xs tabular-nums text-foreground">
            {r.record_count.toLocaleString('en-IN')}
          </span>
        ),
      },
      {
        key: 'size',
        header: 'Size',
        align: 'right',
        render: (r) => (
          <span className="font-mono text-xs tabular-nums text-muted-foreground whitespace-nowrap">
            {formatBytes(r.file_size_bytes)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (r) => {
          const tone =
            r.status === 'completed'
              ? 'completed'
              : r.status === 'failed'
                ? 'failed'
                : 'pending'
          return (
            <div title={r.error_message || undefined}>
              <StatusBadge status={r.status.toUpperCase()} tone={tone} />
            </div>
          )
        },
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (r) => (
          <div className="flex justify-end gap-1.5">
            {r.status === 'completed' ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleDownload(r)}
                disabled={downloadingId === r.id}
              >
                <Download className="h-3.5 w-3.5" />
                {downloadingId === r.id ? 'Downloading…' : 'Download'}
              </Button>
            ) : r.status === 'failed' && canExport ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleRetry(r)}
                disabled={generating}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [canExport, downloadingId, generating, handleDownload, handleRetry],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('reports.title')}
        subtitle={t('reports.subtitle')}
        crumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Analytics & System' },
          { label: 'Reports' },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            Generate Report
          </CardTitle>
          <CardDescription>
            Select an authorized report type, IST date range, filters, and export format.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {authorizedTypes.length === 0 && !loading ? (
            <p className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
              Your role does not have report export permissions.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {authorizedTypes.map((typeKey) => {
                  const info = REPORT_META[typeKey]
                  const Icon = info.icon
                  const isActive = selectedType === typeKey
                  return (
                    <button
                      key={typeKey}
                      type="button"
                      onClick={() => setSelectedType(typeKey)}
                      className={`flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-colors ${
                        isActive
                          ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                          : 'border-border bg-card hover:bg-muted/40'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Icon className={`h-4 w-4 ${isActive ? 'text-primary' : 'text-muted-foreground'}`} />
                        <span className="text-sm font-semibold text-foreground">{info.label}</span>
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">{info.description}</p>
                    </button>
                  )
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Date Range (IST)</label>
                  <Select value={datePreset} onValueChange={(v) => setDatePreset(v as BackendDatePreset)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(DATE_PRESET_LABELS) as BackendDatePreset[]).map((key) => (
                        <SelectItem key={key} value={key}>
                          {DATE_PRESET_LABELS[key]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {datePreset === 'custom' ? (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">Start Date</label>
                      <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">End Date</label>
                      <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                    </div>
                  </>
                ) : null}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">City</label>
                  <Select value={city} onValueChange={setCity}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Cities</SelectItem>
                      {(meta?.cities ?? []).map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {(selectedType === 'revenue' || selectedType === 'trips' || selectedType === 'commission') ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">Vehicle Category</label>
                    <Select value={categoryId} onValueChange={setCategoryId}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Categories</SelectItem>
                        {(meta?.vehicle_categories ?? []).map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>
                            {cat.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}

                {(selectedType === 'revenue' || selectedType === 'trips') ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">Payment Method</label>
                    <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Methods</SelectItem>
                        <SelectItem value="upi">UPI</SelectItem>
                        <SelectItem value="card">Card</SelectItem>
                        <SelectItem value="wallet">Wallet</SelectItem>
                        <SelectItem value="cash">Cash / COD</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Export Format</label>
                  <Select value={format} onValueChange={(v) => setFormat(v as BackendReportFormat)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(FORMAT_LABELS) as BackendReportFormat[]).map((fmt) => (
                        <SelectItem key={fmt} value={fmt}>
                          {FORMAT_LABELS[fmt]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-end pt-1">
                <Button
                  onClick={() => void handleGenerate()}
                  disabled={generating || !canExport || authorizedTypes.length === 0}
                >
                  {generating ? 'Generating Report…' : 'Generate Report'}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="space-y-4">
        <TableToolbar>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(1)
            }}
            placeholder="Search report ID, type, or requester…"
            ariaLabel="Search reports"
          />
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[150px]" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="processing">Processing</SelectItem>
            </SelectContent>
          </Select>
        </TableToolbar>

        <DataTable
          columns={columns}
          data={jobs}
          loading={loading}
          error={error}
          onRetry={() => void loadData()}
          getRowKey={(r) => r.id}
          emptyTitle="No reports generated yet"
          emptyDescription="Generate a report above to persist and download real database exports."
          pagination={{
            page,
            totalPages,
            total: totalJobs,
            pageSize: PAGE_SIZE,
            onPageChange: setPage,
          }}
        />
      </div>
    </div>
  )
}
