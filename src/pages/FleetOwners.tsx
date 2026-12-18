import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import DocumentPreviewModal from '@/components/DocumentPreviewModal'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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

export default function FleetOwners() {
  const [query, setQuery] = useState('')
  const [kyc, setKyc] = useState('')
  const [docStatus, setDocStatus] = useState('')
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [previewDoc, setPreviewDoc] = useState<{ title: string; status: string; url: string } | null>(null)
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
  const rows = owners.data?.owners ?? []

  async function openOwner(row: FleetOwnerRow) {
    setLoadingDetail(true)
    try {
      setSelected(await fetchFleetOwnerDetail(row.id))
    } catch (error) {
      const msg = getApiErrorMessage(error)
      toast.error(msg)
      setSelected({ error: msg })
    } finally {
      setLoadingDetail(false)
    }
  }

  useEffect(() => {
    if (!selected && rows.length === 1) {
      void openOwner(rows[0])
    }
  }, [rows, selected])

  async function previewOwnerDocument(document: Record<string, unknown>) {
    if (!selected?.id) return
    try {
      const url = await fetchFleetOwnerDocumentUrl(String(selected.id), String(document.id))
      if (!url) {
        toast.error('Document preview URL is unavailable')
        return
      }
      setPreviewDoc({
        title: String(document.document_type).replace(/_/g, ' '),
        status: String(document.status ?? 'pending'),
        url,
      })
    } catch (error) {
      toast.error(getApiErrorMessage(error))
    }
  }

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

  const ownerDocuments = Array.isArray(selected?.documents) ? (selected.documents as Record<string, unknown>[]) : []
  const activity = Array.isArray(selected?.activity) ? (selected.activity as Record<string, unknown>[]) : []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fleet owners"
        subtitle="Owner KYC and fleet vehicle documents. Approval is limited to Super Admin and Operations Admin."
      />
      <div className="flex gap-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search business or phone" />
        <select className="rounded-md border px-3" value={kyc} onChange={(event) => setKyc(event.target.value)}>
          <option value="">All KYC</option>
          <option value="pending">Pending</option>
          <option value="under_review">Under review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>
      {owners.loading ? <p className="text-sm text-muted-foreground">Loading owners…</p> : null}
      {owners.error ? <p className="text-sm text-red-600">{owners.error}</p> : null}
      {!owners.loading && rows.length === 0 ? <p className="text-sm text-muted-foreground">No fleet owners match this filter.</p> : null}
      <Card>
        <CardContent className="space-y-2 p-4">
          {rows.map((row) => (
            <div key={row.id} className="flex items-center justify-between border-b py-2 text-sm">
              <div>
                <p className="font-medium">{row.business_name || 'Unnamed Fleet'}</p>
                <p className="text-xs text-muted-foreground">
                  {row.kyc_status.replace(/_/g, ' ')} · {row.document_count ?? 0} docs · {row.driver_count} drivers · {row.vehicle_count} vehicles
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => void openOwner(row)}>
                Review KYC
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
      {loadingDetail ? <p className="text-sm text-muted-foreground">Loading owner KYC details…</p> : null}
      {selected ? (
        <Card>
          <CardContent className="space-y-3 p-4 text-sm">
            <p className="text-base font-semibold">{String(selected.business_name ?? selected.error ?? '')}</p>
            <p>{String(selected.owner_full_name ?? '')} · {String(selected.city ?? '')} · {String(selected.phone ?? '')}</p>
            <p>KYC {String(selected.kyc_status ?? '')}</p>
            {selected.kyc_rejection_reason ? <p>Rejection: {String(selected.kyc_rejection_reason)}</p> : null}
            {selected.kyc_verified_at ? <p>Verified {String(selected.kyc_verified_at)}</p> : null}
            {flags.can_approve_owner_kyc ? (
              <Button onClick={() => setPending({ kind: 'owner', id: String(selected.id), action: 'approve' })}>Approve KYC</Button>
            ) : null}
            {flags.can_reject_owner_kyc ? (
              <Button variant="outline" onClick={() => setPending({ kind: 'owner', id: String(selected.id), action: 'reject' })}>Reject KYC</Button>
            ) : null}
            {ownerDocuments.length === 0 ? (
              <p className="text-muted-foreground">No owner KYC documents uploaded yet.</p>
            ) : (
              ownerDocuments.map((document) => (
                <div key={String(document.id)} className="flex items-center justify-between border-t pt-2">
                  <span>{String(document.document_type).replace(/_/g, ' ')} · {String(document.status)}</span>
                  <Button variant="outline" size="sm" onClick={() => void previewOwnerDocument(document)}>Preview</Button>
                </div>
              ))
            )}
            {activity.length > 0 ? <p className="font-medium">Verification history</p> : null}
            {activity.map((row) => (
              <p key={String(row.id)}>{String(row.created_at)} · {String(row.title)}{row.reason ? ` · ${String(row.reason)}` : ''}</p>
            ))}
          </CardContent>
        </Card>
      ) : null}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Vehicle documents</h2>
        <select className="rounded-md border px-3" value={docStatus} onChange={(event) => setDocStatus(event.target.value)}>
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="expired">Expired</option>
        </select>
      </div>
      {documents.loading ? <p className="text-sm text-muted-foreground">Loading documents…</p> : null}
      {documents.error ? <p className="text-sm text-red-600">{documents.error}</p> : null}
      {!documents.loading && (documents.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No vehicle documents in this filter.</p> : null}
      <Card>
        <CardContent className="space-y-2 p-4">
          {(documents.data ?? []).map((row) => (
            <div key={String(row.id)} className="flex items-center justify-between border-b py-2 text-sm">
              <span>
                {String(row.document_type)} · {String(row.status)} · {String(row.registration_number)}
                {row.expiry_date ? ` · expires ${String(row.expiry_date)}` : ''}
                {row.rejection_reason ? ` · ${String(row.rejection_reason)}` : ''}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => void openFleetDocument(String(row.id))}>Preview</Button>
                {flags.can_approve_documents && !row.superseded ? (
                  <Button onClick={() => setPending({ kind: 'document', id: String(row.id), action: 'approve' })}>Approve</Button>
                ) : null}
                {flags.can_reject_documents && !row.superseded ? (
                  <Button variant="outline" onClick={() => setPending({ kind: 'document', id: String(row.id), action: 'reject' })}>Reject</Button>
                ) : null}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
      <DocumentPreviewModal
        open={previewDoc !== null}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title ?? 'Owner document'}
        fileUrl={previewDoc?.url}
        status={previewDoc?.status}
      />
      <ConfirmDialog
        open={pending !== null}
        title={pending?.action === 'reject' ? 'Reject this submission' : 'Approve this submission'}
        description={pending?.action === 'reject' ? 'The owner will see this reason and can resubmit.' : 'This records your decision. It does not skip other vehicle or driver checks.'}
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
