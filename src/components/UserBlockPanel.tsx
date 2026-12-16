import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  History,
  RotateCcw,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  blockPortalUser,
  escalatePortalUserSuspension,
  fetchPortalUserBlockStatus,
  reinstatePortalUser,
  reviewPortalSuspensionEscalation,
  suspendPortalUser,
  unblockPortalUser,
  type PortalBlockStatus,
  type PortalSuspensionCategory,
  type PortalUserSuspension,
} from '@/api/services/portal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { useAuth } from '@/context/AuthContext'
import { formatRemainingDuration } from '@/components/userBlockDuration'

const CATEGORY_OPTIONS: Array<{ value: PortalSuspensionCategory; label: string }> = [
  { value: 'behavior_misconduct', label: 'Behavior / Misconduct' },
  { value: 'safety_incident', label: 'Safety Incident' },
  { value: 'abuse_fraud', label: 'Abuse / Policy Violation' },
  { value: 'cancellation_abuse', label: 'Excessive Cancellations' },
  { value: 'operational_disruption', label: 'Operational Disruption' },
  { value: 'other', label: 'Other' },
]

function formatWhen(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

export function UserBlockPanel({
  userId,
  onChanged,
}: {
  userId: string
  onChanged?: (blocked: boolean, reason: string) => void
}) {
  const { user, hasPermission } = useAuth()
  const canSuspendTemp = hasPermission('users.suspend_temp')
  const canSuspendExtend = hasPermission('users.suspend_extend')
  const canModeratePermanent = hasPermission('customers.moderate')

  const [status, setStatus] = useState<PortalBlockStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Temporary suspension form state
  const [tempOpen, setTempOpen] = useState(false)
  const [category, setCategory] = useState<PortalSuspensionCategory>('behavior_misconduct')
  const [durationHours, setDurationHours] = useState('24')
  const [tempReason, setTempReason] = useState('')
  const [internalNotes, setInternalNotes] = useState('')
  const [incidentRef, setIncidentRef] = useState('')

  // Escalation request form state
  const [escalateOpen, setEscalateOpen] = useState(false)
  const [escalateHours, setEscalateHours] = useState('48')
  const [escalateReason, setEscalateReason] = useState('')
  const [escalateRef, setEscalateRef] = useState('')

  // Escalation review state
  const [approvedHours, setApprovedHours] = useState('48')
  const [decisionReason, setDecisionReason] = useState('')

  // Early reinstatement state
  const [reinstateOpen, setReinstateOpen] = useState(false)
  const [reinstateReason, setReinstateReason] = useState('')

  // Permanent block state
  const [permReason, setPermReason] = useState('')

  // Live countdown tick every 30s when actively suspended
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!status?.is_temporarily_suspended) return
    const timer = window.setInterval(() => setTick((t) => t + 1), 30000)
    return () => window.clearInterval(timer)
  }, [status?.is_temporarily_suspended])

  const loadStatus = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const next = await fetchPortalUserBlockStatus(userId)
      setStatus(next)
      if (next.active_suspension?.pending_escalation) {
        setApprovedHours(String(next.active_suspension.pending_escalation.requested_additional_hours))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load account moderation status.')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const activeSusp: PortalUserSuspension | null = status?.active_suspension ?? null
  const recentEscalationTarget: PortalUserSuspension | null =
    activeSusp ?? status?.suspensions?.[0] ?? null
  const pendingEsc = activeSusp?.pending_escalation ?? recentEscalationTarget?.pending_escalation ?? null
  const isBlocked = Boolean(status?.is_blocked)
  const isSelfEscalation = Boolean(pendingEsc?.requested_by?.id && user?.id && pendingEsc.requested_by.id === user.id)

  async function handleTemporarySuspend() {
    const trimmed = tempReason.trim()
    if (trimmed.length < 5) {
      setError('Enter a clear suspension reason (at least 5 characters).')
      return
    }
    const hrs = Number.parseInt(durationHours, 10)
    if (!Number.isFinite(hrs) || hrs < 1 || hrs > 24) {
      setError('Temporary suspension duration must be between 1 and 24 hours.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const updated = await suspendPortalUser(userId, {
        category,
        duration_hours: hrs,
        reason: trimmed,
        internal_notes: internalNotes.trim(),
        incident_reference: incidentRef.trim(),
      })
      setTempOpen(false)
      setTempReason('')
      setInternalNotes('')
      setIncidentRef('')
      toast.success('Temporary suspension applied', {
        description: `Account suspended for ${hrs} hour(s).`,
      })
      await loadStatus()
      onChanged?.(Boolean(updated.is_blocked), updated.block_reason || '')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not apply temporary suspension.'
      setError(msg)
      toast.error('Suspension failed', { description: msg })
    } finally {
      setBusy(false)
    }
  }

  async function handleEscalate() {
    const trimmed = escalateReason.trim()
    if (trimmed.length < 5) {
      setError('Enter an escalation justification (at least 5 characters).')
      return
    }
    const hrs = Number.parseInt(escalateHours, 10)
    if (!Number.isFinite(hrs) || hrs < 1 || hrs > 720) {
      setError('Additional extension hours must be between 1 and 720.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await escalatePortalUserSuspension(userId, {
        additional_hours: hrs,
        reason: trimmed,
        suspension_id: recentEscalationTarget?.id,
        incident_reference: escalateRef.trim(),
      })
      setEscalateOpen(false)
      setEscalateReason('')
      setEscalateRef('')
      toast.success('Escalation submitted', {
        description: 'Sent to General Admin / Super Admin for review.',
      })
      await loadStatus()
      onChanged?.(Boolean(status?.is_blocked), status?.block_reason || '')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not submit escalation.'
      setError(msg)
      toast.error('Escalation failed', { description: msg })
    } finally {
      setBusy(false)
    }
  }

  async function handleReviewEscalation(decision: 'approve' | 'reject') {
    if (!pendingEsc) return
    const trimmed = decisionReason.trim()
    if (trimmed.length < 5) {
      setError('Enter a decision reason (at least 5 characters).')
      return
    }
    const hrs = Number.parseInt(approvedHours, 10)
    if (decision === 'approve' && (!Number.isFinite(hrs) || hrs < 1 || hrs > 720)) {
      setError('Approved additional hours must be between 1 and 720.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await reviewPortalSuspensionEscalation(pendingEsc.id, {
        decision,
        decision_reason: trimmed,
        ...(decision === 'approve' ? { approved_additional_hours: hrs } : {}),
      })
      setDecisionReason('')
      toast.success(decision === 'approve' ? 'Escalation approved' : 'Escalation rejected')
      await loadStatus()
      onChanged?.(Boolean(status?.is_blocked), status?.block_reason || '')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not review escalation.'
      setError(msg)
      toast.error('Review failed', { description: msg })
    } finally {
      setBusy(false)
    }
  }

  async function handleReinstate() {
    const trimmed = reinstateReason.trim()
    if (trimmed.length < 5) {
      setError('Enter a reinstatement reason (at least 5 characters).')
      return
    }
    setBusy(true)
    setError('')
    try {
      await reinstatePortalUser(userId, trimmed)
      setReinstateOpen(false)
      setReinstateReason('')
      toast.success('Account reinstated early')
      await loadStatus()
      onChanged?.(Boolean(status?.is_blocked), status?.block_reason || '')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not reinstate account.'
      setError(msg)
      toast.error('Reinstatement failed', { description: msg })
    } finally {
      setBusy(false)
    }
  }

  async function handlePermanentBlockToggle(nextBlocked: boolean) {
    const trimmed = permReason.trim()
    if (!trimmed) {
      setError('Enter a mandatory reason before changing permanent block status.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const updated = nextBlocked
        ? await blockPortalUser(userId, trimmed)
        : await unblockPortalUser(userId, trimmed)
      setPermReason('')
      toast.success(nextBlocked ? 'Account permanently blocked' : 'Permanent block removed')
      await loadStatus()
      onChanged?.(Boolean(updated.is_blocked), updated.block_reason || '')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed.'
      setError(msg)
      toast.error('Moderation update failed', { description: msg })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <ShieldAlert className="h-3.5 w-3.5" />
            Account Moderation
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Time-limited suspension, Admin escalations, and permanent account blocks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isBlocked ? (
            <Badge variant="destructive">Permanently Blocked</Badge>
          ) : activeSusp ? (
            <Badge variant="warning">
              {activeSusp.suspension_type === 'extended' ? 'Extended Suspension' : 'Temp Suspended (24h)'}
            </Badge>
          ) : (
            <Badge variant="success">Active Standing</Badge>
          )}
          {pendingEsc ? <Badge variant="info">Escalation Pending</Badge> : null}
        </div>
      </div>

      {loading && !status ? (
        <p className="text-xs text-muted-foreground">Loading moderation status…</p>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      ) : null}

      {/* Permanent Block Callout */}
      {isBlocked && status ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-1 text-xs">
          <p className="font-semibold text-destructive flex items-center gap-1.5">
            <ShieldBan className="h-3.5 w-3.5" />
            Account Permanently Blocked
          </p>
          <p className="text-foreground">Reason: {status.block_reason || 'No reason recorded'}</p>
          <p className="text-[11px] text-muted-foreground">
            Blocked {formatWhen(status.blocked_at)}
            {status.blocked_by_phone ? ` · by ${status.blocked_by_phone}` : ''}
          </p>
        </div>
      ) : null}

      {/* Active Temporary Suspension Callout */}
      {activeSusp ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              {activeSusp.category_label} ({formatRemainingDuration(activeSusp.expires_at)})
            </span>
            <span className="text-[11px] font-mono text-muted-foreground">
              Until {formatWhen(activeSusp.expires_at)}
            </span>
          </div>
          <p className="text-foreground">{activeSusp.reason}</p>
          {activeSusp.incident_reference || activeSusp.support_ticket_code ? (
            <p className="text-[11px] text-muted-foreground">
              Ref: {activeSusp.support_ticket_code || activeSusp.incident_reference}
            </p>
          ) : null}
          <p className="text-[11px] text-muted-foreground">
            Initiated {formatWhen(activeSusp.starts_at)}
            {activeSusp.initiated_by ? ` by ${activeSusp.initiated_by.name} (${activeSusp.initiated_by.role})` : ''}
          </p>
          {activeSusp.internal_notes ? (
            <p className="rounded bg-muted/60 px-2 py-1 text-[11px] text-muted-foreground">
              Internal notes: {activeSusp.internal_notes}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Pending Escalation Review Card (General Admin / Super Admin) */}
      {pendingEsc ? (
        <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
              <ArrowUpRight className="h-3.5 w-3.5" />
              Extension Requested (+{pendingEsc.requested_additional_hours}h)
            </span>
            <span className="text-[11px] text-muted-foreground">
              {formatWhen(pendingEsc.created_at)}
            </span>
          </div>
          <p className="text-foreground">{pendingEsc.reason}</p>
          <p className="text-[11px] text-muted-foreground">
            Requested by {pendingEsc.requested_by?.name || 'Operations'}{' '}
            {pendingEsc.requested_by?.role ? `(${pendingEsc.requested_by.role})` : ''}
            {pendingEsc.incident_reference ? ` · Ref: ${pendingEsc.incident_reference}` : ''}
          </p>

          {canSuspendExtend ? (
            isSelfEscalation ? (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                You submitted this escalation; another General Admin or Super Admin must review it.
              </p>
            ) : (
              <div className="space-y-2 pt-1 border-t border-border/60">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] text-muted-foreground mb-1">
                      Approved hours (1–720)
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={720}
                      value={approvedHours}
                      onChange={(e) => setApprovedHours(e.target.value)}
                      disabled={busy}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-muted-foreground mb-1">
                      Decision reason (mandatory)
                    </label>
                    <Input
                      value={decisionReason}
                      onChange={(e) => setDecisionReason(e.target.value)}
                      placeholder="Document justification for approval or rejection"
                      disabled={busy}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleReviewEscalation('approve')}
                  >
                    Approve Extension
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleReviewEscalation('reject')}
                  >
                    Reject Escalation
                  </Button>
                </div>
              </div>
            )
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Awaiting General Admin or Super Admin review.
            </p>
          )}
        </div>
      ) : null}

      {/* Temporary Suspension & Escalation Controls */}
      {!isBlocked ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {!activeSusp && canSuspendTemp ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setTempOpen((prev) => !prev)
                  setEscalateOpen(false)
                }}
              >
                <Clock className="h-3.5 w-3.5" />
                {tempOpen ? 'Close Temp Suspension' : 'Suspend Temporarily (≤24h)'}
              </Button>
            ) : null}

            {!pendingEsc && recentEscalationTarget && canSuspendTemp ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setEscalateOpen((prev) => !prev)
                  setTempOpen(false)
                  setReinstateOpen(false)
                }}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                {escalateOpen ? 'Close Escalation' : 'Escalate >24h'}
              </Button>
            ) : null}

            {activeSusp && canSuspendExtend ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setReinstateOpen((prev) => !prev)
                  setEscalateOpen(false)
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {reinstateOpen ? 'Cancel Reinstatement' : 'Reinstate Early'}
              </Button>
            ) : null}
          </div>

          {tempOpen && canSuspendTemp && !activeSusp ? (
            <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] text-muted-foreground mb-1">Category</label>
                  <Select
                    value={category}
                    onValueChange={(v) => setCategory(v as PortalSuspensionCategory)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORY_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-[11px] text-muted-foreground mb-1">
                    Duration (1–24 hours)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={24}
                    value={durationHours}
                    onChange={(e) => setDurationHours(e.target.value)}
                    disabled={busy}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">
                  Account holder reason (visible to user)
                </label>
                <textarea
                  rows={2}
                  value={tempReason}
                  onChange={(e) => setTempReason(e.target.value)}
                  disabled={busy}
                  placeholder="Describe policy violation or safety hold clearly"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] text-muted-foreground mb-1">
                    Incident / Ticket Ref (optional)
                  </label>
                  <Input
                    value={incidentRef}
                    onChange={(e) => setIncidentRef(e.target.value)}
                    placeholder="e.g. TKT-9012 or INC-44"
                    disabled={busy}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-muted-foreground mb-1">
                    Internal evidence notes (admin only)
                  </label>
                  <Input
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Reviewer evidence summary"
                    disabled={busy}
                  />
                </div>
              </div>
              <Button size="sm" disabled={busy} onClick={() => void handleTemporarySuspend()}>
                {busy ? 'Applying…' : 'Confirm Temporary Suspension'}
              </Button>
            </div>
          ) : null}

          {escalateOpen && canSuspendTemp && !pendingEsc ? (
            <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] text-muted-foreground mb-1">
                    Additional hours requested (max 720h)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={720}
                    value={escalateHours}
                    onChange={(e) => setEscalateHours(e.target.value)}
                    disabled={busy}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-muted-foreground mb-1">
                    Incident / Ticket Ref (optional)
                  </label>
                  <Input
                    value={escalateRef}
                    onChange={(e) => setEscalateRef(e.target.value)}
                    placeholder="e.g. INC-991"
                    disabled={busy}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">
                  Escalation justification for General / Super Admin
                </label>
                <textarea
                  rows={2}
                  value={escalateReason}
                  onChange={(e) => setEscalateReason(e.target.value)}
                  disabled={busy}
                  placeholder="Why extended suspension beyond 24h is needed"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
              <Button size="sm" disabled={busy} onClick={() => void handleEscalate()}>
                {busy ? 'Submitting…' : 'Submit Escalation Request'}
              </Button>
            </div>
          ) : null}

          {reinstateOpen && activeSusp && canSuspendExtend ? (
            <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2 text-xs">
              <label className="block text-[11px] text-muted-foreground">
                Reinstatement reason (mandatory)
              </label>
              <Input
                value={reinstateReason}
                onChange={(e) => setReinstateReason(e.target.value)}
                placeholder="Reason for lifting temporary suspension early"
                disabled={busy}
              />
              <Button size="sm" disabled={busy} onClick={() => void handleReinstate()}>
                {busy ? 'Reinstating…' : 'Confirm Early Reinstatement'}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Permanent Block / Unblock (strictly separated, Admin & Super Admin only) */}
      {canModeratePermanent ? (
        <>
          <Separator />
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
              <span>{isBlocked ? 'Lift Permanent Account Block' : 'Permanent Account Block (Indefinite)'}</span>
            </div>
            <textarea
              rows={2}
              value={permReason}
              onChange={(e) => setPermReason(e.target.value)}
              disabled={busy}
              placeholder={
                isBlocked
                  ? 'Reason for unblocking permanently blocked account'
                  : 'Reason for permanent block (severe fraud/safety only — does not expire automatically)'
              }
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <Button
              size="sm"
              variant={isBlocked ? 'outline' : 'destructive'}
              disabled={busy}
              onClick={() => void handlePermanentBlockToggle(!isBlocked)}
            >
              {isBlocked ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {busy ? 'Unblocking…' : 'Remove Permanent Block'}
                </>
              ) : (
                <>
                  <ShieldBan className="h-3.5 w-3.5" />
                  {busy ? 'Blocking…' : 'Permanently Block Account'}
                </>
              )}
            </Button>
          </div>
        </>
      ) : null}

      {/* Chronological Moderation & Audit History */}
      {status && ((status.suspension_audit_events?.length ?? 0) > 0 || status.history.length > 0) ? (
        <>
          <Separator />
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <History className="h-3.5 w-3.5" />
              Moderation History
            </p>
            <ul className="space-y-2 max-h-56 overflow-y-auto pr-1 text-xs">
              {(status.suspension_audit_events ?? []).map((evt) => (
                <li key={evt.id} className="rounded-lg border border-border/70 bg-muted/20 p-2 space-y-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-medium text-foreground">{evt.event_type.replace(/_/g, ' ')}</span>
                    <span className="text-[11px] text-muted-foreground">{formatWhen(evt.created_at)}</span>
                  </div>
                  {evt.reason ? <p className="text-muted-foreground">{evt.reason}</p> : null}
                  {evt.actor ? (
                    <p className="text-[11px] text-muted-foreground">
                      Actor: {evt.actor.name} ({evt.actor.role})
                    </p>
                  ) : null}
                </li>
              ))}
              {status.history.map((item) => (
                <li key={item.id} className="rounded-lg border border-border/70 bg-muted/20 p-2 space-y-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-medium text-destructive">
                      PERMANENT {item.action.toUpperCase()}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{formatWhen(item.created_at)}</span>
                  </div>
                  <p className="text-muted-foreground">{item.reason}</p>
                  {item.actor_phone ? (
                    <p className="text-[11px] text-muted-foreground">Actor: {item.actor_phone}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </section>
  )
}
