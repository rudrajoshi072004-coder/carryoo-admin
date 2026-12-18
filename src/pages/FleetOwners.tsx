import { useCallback, useMemo, useState } from 'react'
import {
  Building2,
  Car,
  CheckCircle2,
  Clock,
  Eye,
  MapPin,
  Phone,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import DocumentPreviewModal from '@/components/DocumentPreviewModal'
import { EmptyState, ErrorState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getApiErrorMessage } from '@/api/client'
import {
  decideFleetDocument,
  decideFleetOwnerKyc,
  fetchFleetOwnerDetail,
  fetchFleetOwnerDocumentUrl,
  fetchFleetOwners,
  fetchFleetVehicleDocuments,
  openFleetDocument,
  type FleetDecisionFlags,
  type FleetOwnerRow,
} from '@/api/services/portal'
import { useAsyncData } from '@/hooks/useAsyncData'

const emptyFlags: FleetDecisionFlags = {
  can_approve_owner_kyc: false,
  can_reject_owner_kyc: false,
  can_approve_documents: false,
  can_reject_documents: false,
}

type PendingDecision = {
  kind: 'owner' | 'document'
  id: string
  action: 'approve' | 'reject'
}

type OwnerDocMeta = {
  label: string
  required: boolean
}

const OWNER_DOC_META: Record<string, OwnerDocMeta> = {
  pan_card: { label: 'PAN Card', required: true },
  aadhaar_front: { label: 'Aadhaar Card (Front)', required: true },
  aadhaar_back: { label: 'Aadhaar Card (Back)', required: true },
  business_reg: { label: 'GSTIN / MSME / Trade License', required: false },
  bank_cheque: { label: 'Cancelled Cheque / Passbook', required: false },
  transport_permit: { label: 'Transport Operator Permit', required: false },
}

const VEHICLE_DOC_LABELS: Record<string, string> = {
  rc_book: 'Registration Certificate (RC)',
  rc: 'Registration Certificate (RC)',
  insurance: 'Insurance Policy',
  permit: 'Transport / Goods Permit',
  fitness: 'Fitness Certificate',
  puc: 'PUC Certificate',
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  under_review: 'Under Review',
  approved: 'Approved',
  rejected: 'Rejected',
  expired: 'Expired',
  active: 'Active',
  invited: 'Invited',
  restricted: 'Restricted',
  inactive: 'Inactive',
}

function humanizeLabel(raw: string): string {
  const clean = String(raw || '').trim()
  if (!clean) return 'Unknown'
  return clean.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function formatOwnerDocLabel(docType: string): OwnerDocMeta {
  const key = String(docType || '').trim().toLowerCase()
  return OWNER_DOC_META[key] ?? { label: humanizeLabel(key), required: false }
}

function formatVehicleDocLabel(docType: string): string {
  const key = String(docType || '').trim().toLowerCase()
  return VEHICLE_DOC_LABELS[key] ?? humanizeLabel(key)
}

function formatStatus(status: string): { label: string; tone: string } {
  const key = String(status || 'pending').trim().toLowerCase()
  const label = STATUS_LABELS[key] ?? humanizeLabel(key)
  const tone = key === 'under_review' || key === 'invited' ? 'info' : key === 'expired' ? 'rejected' : key
  return { label, tone }
}

function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : plural ?? `${singular}s`}`
}

function formatIstTimestamp(iso: unknown): string {
  if (typeof iso !== 'string' || !iso.trim()) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
  return `${formatted} IST`
}

function formatIstDate(iso: unknown): string {
  if (typeof iso !== 'string' || !iso.trim()) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export default function FleetOwners() {
  const [query, setQuery] = useState('')
  const [kyc, setKyc] = useState('')
  const [docStatus, setDocStatus] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('overview')
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [previewDoc, setPreviewDoc] = useState<{
    title: string
    subtitle?: string
    status: string
    url: string
  } | null>(null)
  const [pending, setPending] = useState<PendingDecision | null>(null)
  const [saving, setSaving] = useState(false)

  const owners = useAsyncData(
    () => fetchFleetOwners({ q: query, kyc_status: kyc || undefined }),
    [query, kyc],
    { cacheKey: `fleet-owners:${query}:${kyc}` },
  )
  const documents = useAsyncData(
    () => fetchFleetVehicleDocuments(docStatus || undefined),
    [docStatus],
    { cacheKey: `fleet-vehicle-docs:${docStatus}` },
  )

  const flags = owners.data?.flags ?? emptyFlags
  const rows = useMemo(() => owners.data?.owners ?? [], [owners.data])
  const allVehicleDocs = useMemo(() => documents.data ?? [], [documents.data])

  const openOwner = useCallback(async (row: FleetOwnerRow) => {
    setDrawerOpen(true)
    setActiveTab('overview')
    setLoadingDetail(true)
    setDetailError(null)
    try {
      setSelected(await fetchFleetOwnerDetail(row.id))
    } catch (error) {
      const msg = getApiErrorMessage(error)
      toast.error(msg)
      setDetailError(msg)
      setSelected(null)
    } finally {
      setLoadingDetail(false)
    }
  }, [])

  async function confirmDecision(reason?: string) {
    if (!pending) return
    setSaving(true)
    try {
      if (pending.kind === 'owner') {
        await decideFleetOwnerKyc(pending.id, pending.action, reason)
        setSelected(await fetchFleetOwnerDetail(pending.id))
      } else {
        await decideFleetDocument(pending.id, pending.action, reason)
      }
      owners.refetch()
      documents.refetch()
      toast.success(pending.action === 'approve' ? 'Verification approved' : 'Verification rejected')
      setPending(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  async function previewOwnerDocument(document: Record<string, unknown>) {
    if (!selected?.id) return
    const docMeta = formatOwnerDocLabel(String(document.document_type ?? ''))
    try {
      const url = await fetchFleetOwnerDocumentUrl(String(selected.id), String(document.id))
      if (!url) {
        toast.error('Document preview URL is unavailable')
        return
      }
      setPreviewDoc({
        title: docMeta.label,
        subtitle: `${String(selected.business_name ?? '')}${selected.owner_full_name ? ` · ${String(selected.owner_full_name)}` : ''}`,
        status: formatStatus(String(document.status ?? 'pending')).label,
        url,
      })
    } catch (error) {
      toast.error(getApiErrorMessage(error))
    }
  }

  const ownerDocuments = useMemo(
    () => (Array.isArray(selected?.documents) ? (selected.documents as Record<string, unknown>[]) : []),
    [selected],
  )
  const ownerVehicles = useMemo(
    () => (Array.isArray(selected?.vehicles) ? (selected.vehicles as Record<string, unknown>[]) : []),
    [selected],
  )
  const ownerDrivers = useMemo(
    () => (Array.isArray(selected?.drivers) ? (selected.drivers as Record<string, unknown>[]) : []),
    [selected],
  )
  const scopedVehicleDocs = useMemo(
    () => allVehicleDocs.filter((d) => selected?.id && String(d.owner_id) === String(selected.id)),
    [allVehicleDocs, selected?.id],
  )

  const sortedActivity = useMemo(() => {
    const raw = Array.isArray(selected?.activity) ? (selected.activity as Record<string, unknown>[]) : []
    return [...raw].sort((a, b) => {
      const ta = Date.parse(String(a.created_at ?? '')) || 0
      const tb = Date.parse(String(b.created_at ?? '')) || 0
      return tb - ta
    })
  }, [selected])

  const selectedKycRaw = String(selected?.kyc_status ?? 'pending').toLowerCase()
  const selectedKycStatus = formatStatus(selectedKycRaw)
  const canApproveNow = flags.can_approve_owner_kyc && selectedKycRaw !== 'approved'
  const canRejectNow = flags.can_reject_owner_kyc && selectedKycRaw !== 'rejected'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fleet Owners"
        subtitle="Manage registered fleet owners, review KYC submissions, and verify fleet vehicle compliance."
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search business, owner name or phone" />
        <select
          className="h-9 rounded-lg border border-input bg-card px-3 text-sm text-foreground"
          value={kyc}
          onChange={(event) => setKyc(event.target.value)}
        >
          <option value="">All KYC Statuses</option>
          <option value="pending">Pending</option>
          <option value="under_review">Under Review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {owners.error ? (
        <ErrorState
          title="Could not load fleet owners"
          description={owners.error}
          action={
            <Button variant="outline" size="sm" onClick={owners.refetch}>
              Retry
            </Button>
          }
        />
      ) : (
        <Card>
          <CardHeader className="border-b border-border/60 px-5 py-3.5">
            <CardTitle className="text-base font-semibold">
              Fleet Owners {!owners.loading ? `(${rows.length})` : ''}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {owners.loading && rows.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">Loading fleet owners…</p>
            ) : rows.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No fleet owners found"
                  description="No fleet owners match the current search or KYC status filter."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Business name</TableHead>
                      <TableHead>Owner name</TableHead>
                      <TableHead>City</TableHead>
                      <TableHead>Vehicles</TableHead>
                      <TableHead>Drivers</TableHead>
                      <TableHead>KYC status</TableHead>
                      <TableHead className="text-right">View details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => {
                      const badge = formatStatus(row.kyc_status)
                      return (
                        <TableRow key={row.id}>
                          <TableCell className="font-medium text-foreground">
                            <div>{row.business_name || 'Unnamed Fleet'}</div>
                            <p className="text-xs font-normal text-muted-foreground">
                              {pluralize(row.document_count ?? 0, 'KYC document')}
                            </p>
                          </TableCell>
                          <TableCell>
                            <div>{row.owner_full_name || '—'}</div>
                            {row.phone ? (
                              <p className="text-xs text-muted-foreground">{row.phone}</p>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-muted-foreground">{row.city || '—'}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {pluralize(row.vehicle_count, 'vehicle')}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {pluralize(row.driver_count, 'driver')}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={badge.label} tone={badge.tone} />
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="outline" size="sm" onClick={() => void openOwner(row)}>
                              View details
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-3.5">
          <div>
            <CardTitle className="text-base font-semibold">Fleet Vehicle Documents</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Cross-fleet vehicle compliance documents across scoped fleet owners.
            </p>
          </div>
          <select
            className="h-9 rounded-lg border border-input bg-card px-3 text-sm text-foreground"
            value={docStatus}
            onChange={(event) => setDocStatus(event.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="expired">Expired</option>
          </select>
        </CardHeader>
        <CardContent className="p-0">
          {documents.loading ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">Loading vehicle documents…</p>
          ) : documents.error ? (
            <div className="p-4">
              <ErrorState title="Could not load vehicle documents" description={documents.error} />
            </div>
          ) : allVehicleDocs.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No vehicle documents found"
                description="No fleet vehicle documents match the selected status filter."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Document</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Expiry</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {allVehicleDocs.map((row) => {
                    const badge = formatStatus(String(row.status ?? 'pending'))
                    return (
                      <TableRow key={String(row.id)}>
                        <TableCell className="font-medium text-foreground">
                          <div>{String(row.registration_number || '—')}</div>
                          {row.business_name ? (
                            <p className="text-xs font-normal text-muted-foreground">
                              {String(row.business_name)}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <div>{formatVehicleDocLabel(String(row.document_type ?? ''))}</div>
                          {row.rejection_reason ? (
                            <p className="mt-0.5 text-xs text-destructive">{String(row.rejection_reason)}</p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={badge.label} tone={badge.tone} />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatIstDate(row.expiry_date)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex flex-wrap justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void openFleetDocument(String(row.id))}
                            >
                              Preview
                            </Button>
                            {flags.can_approve_documents && !row.superseded ? (
                              <Button
                                size="sm"
                                onClick={() => setPending({ kind: 'document', id: String(row.id), action: 'approve' })}
                              >
                                Approve
                              </Button>
                            ) : null}
                            {flags.can_reject_documents && !row.superseded ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPending({ kind: 'document', id: String(row.id), action: 'reject' })}
                              >
                                Reject
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {drawerOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-3xl flex-col bg-card text-foreground shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-border/60 bg-muted/25 px-6 py-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  <h2 className="text-lg font-semibold">
                    {loadingDetail ? 'Loading fleet owner…' : String(selected?.business_name ?? 'Fleet Owner Details')}
                  </h2>
                  {selected ? (
                    <StatusBadge status={selectedKycStatus.label} tone={selectedKycStatus.tone} />
                  ) : null}
                </div>
                {selected ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3.5 w-3.5" />
                      {String(selected.owner_full_name || '—')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5" />
                      {String(selected.phone || '—')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {String(selected.city || '—')}
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                {selected && canApproveNow ? (
                  <Button
                    size="sm"
                    onClick={() => setPending({ kind: 'owner', id: String(selected.id), action: 'approve' })}
                  >
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    Approve KYC
                  </Button>
                ) : null}
                {selected && canRejectNow ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setPending({ kind: 'owner', id: String(selected.id), action: 'reject' })}
                  >
                    <XCircle className="mr-1.5 h-4 w-4" />
                    Reject KYC
                  </Button>
                ) : null}
                <Button variant="ghost" size="icon" onClick={() => setDrawerOpen(false)} aria-label="Close details">
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingDetail ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  Loading owner profile, documents, and fleet records…
                </p>
              ) : detailError ? (
                <ErrorState title="Could not load fleet owner details" description={detailError} />
              ) : selected ? (
                <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
                  <TabsList className="flex flex-wrap">
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="documents">KYC Documents ({ownerDocuments.length})</TabsTrigger>
                    <TabsTrigger value="vehicles">Vehicles ({ownerVehicles.length})</TabsTrigger>
                    <TabsTrigger value="drivers">Drivers ({ownerDrivers.length})</TabsTrigger>
                    <TabsTrigger value="history">Activity History ({sortedActivity.length})</TabsTrigger>
                  </TabsList>

                  <TabsContent value="overview" className="space-y-4">
                    {selected.kyc_rejection_reason ? (
                      <div className="rounded-lg border border-destructive/30 bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-xs text-destructive">
                        <span className="font-semibold">KYC rejection reason:</span>{' '}
                        {String(selected.kyc_rejection_reason)}
                      </div>
                    ) : null}

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                        <p className="text-xs text-muted-foreground">Owner KYC</p>
                        <div className="mt-1">
                          <StatusBadge status={selectedKycStatus.label} tone={selectedKycStatus.tone} />
                        </div>
                      </div>
                      <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                        <p className="text-xs text-muted-foreground">KYC Documents</p>
                        <p className="mt-1 text-base font-semibold">
                          {pluralize(ownerDocuments.length, 'document')}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                        <p className="text-xs text-muted-foreground">Fleet Vehicles</p>
                        <p className="mt-1 text-base font-semibold">
                          {pluralize(ownerVehicles.length, 'vehicle')}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                        <p className="text-xs text-muted-foreground">Fleet Drivers</p>
                        <p className="mt-1 text-base font-semibold">
                          {pluralize(ownerDrivers.length, 'driver')}
                        </p>
                      </div>
                    </div>

                    <Card>
                      <CardHeader className="px-4 py-3">
                        <CardTitle className="text-sm font-semibold">Profile &amp; Submission Summary</CardTitle>
                      </CardHeader>
                      <CardContent className="grid grid-cols-1 gap-2.5 px-4 pb-4 text-xs sm:grid-cols-2">
                        <div>
                          <span className="text-muted-foreground">Business Name:</span>{' '}
                          <span className="font-medium">{String(selected.business_name || '—')}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Owner Name:</span>{' '}
                          <span className="font-medium">{String(selected.owner_full_name || '—')}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">City &amp; Address:</span>{' '}
                          <span className="font-medium">
                            {String(selected.city || '—')}
                            {selected.address ? ` · ${String(selected.address)}` : ''}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">KYC Submitted:</span>{' '}
                          <span className="font-medium">{formatIstTimestamp(selected.kyc_submitted_at)}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">KYC Verified:</span>{' '}
                          <span className="font-medium">{formatIstTimestamp(selected.kyc_verified_at)}</span>
                        </div>
                      </CardContent>
                    </Card>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold">Latest Activity</h3>
                        {sortedActivity.length > 5 ? (
                          <Button variant="link" size="sm" onClick={() => setActiveTab('history')}>
                            View all ({sortedActivity.length})
                          </Button>
                        ) : null}
                      </div>
                      {sortedActivity.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No verification activity recorded yet.</p>
                      ) : (
                        <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
                          {sortedActivity.slice(0, 5).map((row) => (
                            <div key={String(row.id)} className="flex items-start justify-between gap-3 text-xs">
                              <div className="flex items-start gap-2">
                                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                <div>
                                  <p className="font-medium">
                                    {String(row.title || humanizeLabel(String(row.action ?? 'activity')))}
                                  </p>
                                  {row.reason ? (
                                    <p className="text-muted-foreground">Reason: {String(row.reason)}</p>
                                  ) : null}
                                </div>
                              </div>
                              <span className="shrink-0 text-muted-foreground">
                                {formatIstTimestamp(row.created_at)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="documents" className="space-y-3">
                    {ownerDocuments.length === 0 ? (
                      <EmptyState
                        title="No KYC documents uploaded"
                        description="This fleet owner has not uploaded any KYC documents yet."
                      />
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-border/60">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Document</TableHead>
                              <TableHead>Requirement</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Reviewed</TableHead>
                              <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {ownerDocuments.map((doc) => {
                              const meta = formatOwnerDocLabel(String(doc.document_type ?? ''))
                              const badge = formatStatus(String(doc.status ?? 'pending'))
                              return (
                                <TableRow key={String(doc.id)}>
                                  <TableCell className="font-medium">
                                    <div>{meta.label}</div>
                                    {doc.rejection_reason ? (
                                      <p className="mt-0.5 text-xs font-normal text-destructive">
                                        {String(doc.rejection_reason)}
                                      </p>
                                    ) : null}
                                  </TableCell>
                                  <TableCell>
                                    <Badge variant={meta.required ? 'info' : 'secondary'}>
                                      {meta.required ? 'Required' : 'Optional'}
                                    </Badge>
                                  </TableCell>
                                  <TableCell>
                                    <StatusBadge status={badge.label} tone={badge.tone} />
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground">
                                    {formatIstTimestamp(doc.reviewed_at)}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={doc.has_file === false}
                                      onClick={() => void previewOwnerDocument(doc)}
                                    >
                                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                                      Preview
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="vehicles" className="space-y-4">
                    {ownerVehicles.length === 0 ? (
                      <EmptyState
                        icon={<Car className="h-5 w-5" />}
                        title="No vehicles registered"
                        description="This fleet owner has not added any vehicles yet."
                      />
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-border/60">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Registration</TableHead>
                              <TableHead>Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {ownerVehicles.map((v) => {
                              const badge = formatStatus(String(v.status ?? 'pending'))
                              return (
                                <TableRow key={String(v.id)}>
                                  <TableCell className="font-medium">
                                    {String(v.registration_number || '—')}
                                  </TableCell>
                                  <TableCell>
                                    <StatusBadge status={badge.label} tone={badge.tone} />
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}

                    {scopedVehicleDocs.length > 0 ? (
                      <div className="space-y-2">
                        <h4 className="text-sm font-semibold">Vehicle Compliance Documents</h4>
                        <div className="overflow-x-auto rounded-lg border border-border/60">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Vehicle</TableHead>
                                <TableHead>Document</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {scopedVehicleDocs.map((doc) => {
                                const badge = formatStatus(String(doc.status ?? 'pending'))
                                return (
                                  <TableRow key={String(doc.id)}>
                                    <TableCell className="font-medium">
                                      {String(doc.registration_number || '—')}
                                    </TableCell>
                                    <TableCell>
                                      {formatVehicleDocLabel(String(doc.document_type ?? ''))}
                                    </TableCell>
                                    <TableCell>
                                      <StatusBadge status={badge.label} tone={badge.tone} />
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <div className="inline-flex gap-2">
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={() => void openFleetDocument(String(doc.id))}
                                        >
                                          Preview
                                        </Button>
                                        {flags.can_approve_documents && !doc.superseded ? (
                                          <Button
                                            size="sm"
                                            onClick={() =>
                                              setPending({ kind: 'document', id: String(doc.id), action: 'approve' })
                                            }
                                          >
                                            Approve
                                          </Button>
                                        ) : null}
                                        {flags.can_reject_documents && !doc.superseded ? (
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                              setPending({ kind: 'document', id: String(doc.id), action: 'reject' })
                                            }
                                          >
                                            Reject
                                          </Button>
                                        ) : null}
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                )
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    ) : null}
                  </TabsContent>

                  <TabsContent value="drivers">
                    {ownerDrivers.length === 0 ? (
                      <EmptyState
                        icon={<Users className="h-5 w-5" />}
                        title="No fleet drivers"
                        description="No drivers are currently associated with this fleet owner."
                      />
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-border/60">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Driver Name</TableHead>
                              <TableHead>Phone</TableHead>
                              <TableHead>Membership Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {ownerDrivers.map((d) => {
                              const badge = formatStatus(String(d.status ?? 'active'))
                              return (
                                <TableRow key={String(d.membership_id)}>
                                  <TableCell className="font-medium">{String(d.name || '—')}</TableCell>
                                  <TableCell className="text-muted-foreground">{String(d.phone || '—')}</TableCell>
                                  <TableCell>
                                    <StatusBadge status={badge.label} tone={badge.tone} />
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="history">
                    {sortedActivity.length === 0 ? (
                      <EmptyState
                        icon={<Clock className="h-5 w-5" />}
                        title="No verification history"
                        description="No owner KYC or fleet verification events have been recorded yet."
                      />
                    ) : (
                      <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-4">
                        {sortedActivity.map((row) => (
                          <div
                            key={String(row.id)}
                            className="flex items-start justify-between gap-3 border-b border-border/40 pb-2 text-xs last:border-b-0 last:pb-0"
                          >
                            <div className="flex items-start gap-2">
                              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <div>
                                <p className="font-medium">
                                  {String(row.title || humanizeLabel(String(row.action ?? 'activity')))}
                                </p>
                                {row.reason ? (
                                  <p className="mt-0.5 text-muted-foreground">Reason: {String(row.reason)}</p>
                                ) : null}
                              </div>
                            </div>
                            <span className="shrink-0 text-muted-foreground">
                              {formatIstTimestamp(row.created_at)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <DocumentPreviewModal
        open={previewDoc !== null}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title ?? 'Owner Document'}
        subtitle={previewDoc?.subtitle}
        fileUrl={previewDoc?.url}
        status={previewDoc?.status}
      />

      <ConfirmDialog
        open={pending !== null}
        title={pending?.action === 'reject' ? 'Reject this submission' : 'Approve this submission'}
        description={
          pending?.action === 'reject'
            ? 'The owner will see this reason and can resubmit updated documents.'
            : 'This records your verification decision. Required vehicle and driver checks remain enforced.'
        }
        confirmLabel={pending?.action === 'reject' ? 'Reject' : 'Approve'}
        tone={pending?.action === 'reject' ? 'danger' : 'primary'}
        withReason={pending?.action === 'reject'}
        reasonRequired={pending?.action === 'reject'}
        minReasonLength={5}
        loading={saving}
        onConfirm={confirmDecision}
        onClose={() => setPending(null)}
      />
    </div>
  )
}
