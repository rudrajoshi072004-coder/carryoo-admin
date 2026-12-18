import { useCallback, useEffect, useMemo, useState } from 'react'
import { Building2, CheckCircle2, Clock, Eye, FileCheck2, MapPin, Phone, User, XCircle } from 'lucide-react'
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
import { cn } from '@/lib/utils'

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
}

function humanizeLabel(raw: string): string {
  const clean = String(raw || '').trim()
  if (!clean) return 'Unknown'
  return clean
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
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
  const tone = key === 'under_review' ? 'info' : key === 'expired' ? 'rejected' : key
  return { label, tone }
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
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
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

  const openOwner = useCallback(async (row: FleetOwnerRow) => {
    setSelectedId(row.id)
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

  useEffect(() => {
    if (!selectedId && rows.length === 1) {
      void openOwner(rows[0])
    }
  }, [rows, selectedId, openOwner])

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

  const sortedActivity = useMemo(() => {
    const raw = Array.isArray(selected?.activity) ? (selected.activity as Record<string, unknown>[]) : []
    return [...raw].sort((a, b) => {
      const ta = Date.parse(String(a.created_at ?? '')) || 0
      const tb = Date.parse(String(b.created_at ?? '')) || 0
      return tb - ta
    })
  }, [selected])

  const selectedKycStatus = formatStatus(String(selected?.kyc_status ?? 'pending'))

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fleet Owners"
        subtitle="Review owner KYC submissions, verify uploaded documents, and manage fleet vehicle compliance."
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
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="border-b border-border/60 px-4 py-3">
            <CardTitle className="text-sm font-semibold">
              Registered Fleet Owners {!owners.loading ? `(${rows.length})` : ''}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2">
            {owners.loading && rows.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">Loading fleet owners…</p>
            ) : rows.length === 0 ? (
              <EmptyState
                title="No fleet owners found"
                description="No fleet owners match the current search or KYC filter."
              />
            ) : (
              <div className="space-y-1">
                {rows.map((row) => {
                  const badge = formatStatus(row.kyc_status)
                  const isSelected = selectedId === row.id
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => void openOwner(row)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors',
                        isSelected
                          ? 'bg-primary/8 ring-1 ring-primary/30'
                          : 'hover:bg-muted/60',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {row.business_name || 'Unnamed Fleet'}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {row.document_count ?? 0} docs · {row.driver_count} drivers · {row.vehicle_count} vehicles
                        </p>
                      </div>
                      <StatusBadge status={badge.label} tone={badge.tone} />
                    </button>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-7">
          {loadingDetail ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Loading owner profile and KYC documents…
              </CardContent>
            </Card>
          ) : detailError ? (
            <ErrorState
              title="Could not load owner KYC details"
              description={detailError}
            />
          ) : !selected ? (
            <EmptyState
              icon={<FileCheck2 className="h-5 w-5" />}
              title="Select a fleet owner"
              description="Choose a fleet owner from the list to inspect profile details, uploaded KYC documents, and verification history."
            />
          ) : (
            <Card>
              <CardHeader className="border-b border-border/60 bg-muted/25 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Building2 className="h-4 w-4 text-primary" />
                      <h2 className="text-base font-semibold text-foreground">
                        {String(selected.business_name ?? 'Unnamed Fleet')}
                      </h2>
                      <StatusBadge status={selectedKycStatus.label} tone={selectedKycStatus.tone} />
                    </div>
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
                        {selected.address ? ` · ${String(selected.address)}` : ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {selected.kyc_submitted_at ? (
                        <span>Submitted: {formatIstTimestamp(selected.kyc_submitted_at)}</span>
                      ) : null}
                      {selected.kyc_verified_at ? (
                        <span>Verified: {formatIstTimestamp(selected.kyc_verified_at)}</span>
                      ) : null}
                    </div>
                  </div>

                  {flags.can_approve_owner_kyc || flags.can_reject_owner_kyc ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {flags.can_approve_owner_kyc ? (
                        <Button
                          size="sm"
                          onClick={() => setPending({ kind: 'owner', id: String(selected.id), action: 'approve' })}
                        >
                          <CheckCircle2 className="mr-1.5 h-4 w-4" />
                          Approve KYC
                        </Button>
                      ) : null}
                      {flags.can_reject_owner_kyc ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPending({ kind: 'owner', id: String(selected.id), action: 'reject' })}
                        >
                          <XCircle className="mr-1.5 h-4 w-4" />
                          Reject KYC
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {selected.kyc_rejection_reason ? (
                  <div className="mt-3 rounded-lg border border-destructive/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-destructive">
                    <span className="font-semibold">Rejection reason:</span> {String(selected.kyc_rejection_reason)}
                  </div>
                ) : null}
              </CardHeader>

              <CardContent className="space-y-5 p-5">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-foreground">
                      Submitted KYC Documents ({ownerDocuments.length})
                    </h3>
                  </div>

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
                                <TableCell className="font-medium text-foreground">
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
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-foreground">Verification History</h3>
                  {sortedActivity.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No verification activity recorded yet.</p>
                  ) : (
                    <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
                      {sortedActivity.map((row) => (
                        <div key={String(row.id)} className="flex items-start justify-between gap-3 text-xs">
                          <div className="flex items-start gap-2">
                            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <div>
                              <p className="font-medium text-foreground">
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
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-3.5">
          <div>
            <CardTitle className="text-base font-semibold">Fleet Vehicle Documents</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Review vehicle compliance documents across scoped fleet owners.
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
          ) : (documents.data ?? []).length === 0 ? (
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
                  {(documents.data ?? []).map((row) => {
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
