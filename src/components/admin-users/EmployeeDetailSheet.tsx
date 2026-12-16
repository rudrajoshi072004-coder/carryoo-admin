import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Check,
  KeyRound,
  MailCheck,
  MailX,
  MapPin,
  Pencil,
  Power,
  RefreshCw,
  Shield,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/api/client'
import {
  activateEmployee,
  assignEmployeeCity,
  changeEmployeeRole,
  deactivateEmployee,
  fetchEmployeeActivity,
  getEmployeeDetail,
  resendEmployeeInvite,
  revokeEmployeeCity,
  revokeEmployeeInvite,
  revokeEmployeeSessions,
  updateEmployee,
  updateEmployeePermissions,
} from '@/api/services/adminUsers'
import type {
  AdminUsersMeta,
  CanonicalAdminRoleCode,
  CityAssignmentRecord,
  EmployeeActivityLog,
  EmployeeDetail,
} from '@/api/types'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Badge } from '@/components/ui/badge'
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PermissionEditor } from './PermissionEditor'
import {
  ROLE_DESCRIPTIONS,
  formatAccountStatus,
  formatAuditAction,
  formatDateTime,
  formatInvitationStatus,
} from './roleCatalog'

export type EmployeeDetailTab = 'overview' | 'cities' | 'permissions' | 'activity' | 'actions'

type EmployeeDetailSheetProps = {
  open: boolean
  employeeId: string | null
  currentUserId: string | null
  meta: AdminUsersMeta | null
  initialTab?: EmployeeDetailTab
  onClose: () => void
  onUpdated: () => void
}

export function EmployeeDetailSheet({
  open,
  employeeId,
  currentUserId,
  meta,
  initialTab = 'overview',
  onClose,
  onUpdated,
}: EmployeeDetailSheetProps) {
  const [tab, setTab] = useState<EmployeeDetailTab>(initialTab)
  const [detail, setDetail] = useState<EmployeeDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Inline profile editing
  const [editingProfile, setEditingProfile] = useState(false)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editCity, setEditCity] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  // Activity pagination
  const [activityRows, setActivityRows] = useState<EmployeeActivityLog[]>([])
  const [activityTotal, setActivityTotal] = useState(0)
  const [activityPage, setActivityPage] = useState(1)
  const [activityLoading, setActivityLoading] = useState(false)

  // Mutation busy state & modals
  const [savingPerms, setSavingPerms] = useState(false)
  const [roleDialogOpen, setRoleDialogOpen] = useState(false)
  const [nextRole, setNextRole] = useState<CanonicalAdminRoleCode>('ops_admin')
  const [roleReason, setRoleReason] = useState('')
  const [roleSaving, setRoleSaving] = useState(false)

  const [confirmAction, setConfirmAction] = useState<
    null | 'deactivate' | 'activate' | 'revoke-invite' | 'revoke-sessions'
  >(null)

  // City assignment management
  const [cityToAssign, setCityToAssign] = useState('')
  const [confirmAssignCity, setConfirmAssignCity] = useState(false)
  const [revokeAssignmentTarget, setRevokeAssignmentTarget] = useState<CityAssignmentRecord | null>(null)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab, employeeId, open])

  const loadDetail = useCallback(async () => {
    if (!open || !employeeId) return
    setLoading(true)
    setError(null)
    try {
      const res = await getEmployeeDetail(employeeId)
      setDetail(res)
      setEditName(res.full_name)
      setEditEmail(res.email)
      setEditCity(res.city)
      setNextRole(res.role as CanonicalAdminRoleCode)
      if (Array.isArray(res.recent_activity)) {
        setActivityRows(res.recent_activity)
      }
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [open, employeeId])

  const loadActivity = useCallback(
    async (pageNum = 1) => {
      if (!open || !employeeId) return
      setActivityLoading(true)
      try {
        const res = await fetchEmployeeActivity(employeeId, { page: pageNum, page_size: 20 })
        setActivityRows(res.results ?? [])
        setActivityTotal(res.count ?? 0)
        setActivityPage(pageNum)
      } catch {
        // Fallback to recent_activity already fetched if pagination fetch fails
      } finally {
        setActivityLoading(false)
      }
    },
    [open, employeeId],
  )

  useEffect(() => {
    if (!open || !employeeId) {
      setDetail(null)
      setEditingProfile(false)
      setError(null)
      return
    }
    void loadDetail()
    void loadActivity(1)
  }, [open, employeeId, loadDetail, loadActivity])

  const isSelf = Boolean(detail && currentUserId && detail.id === currentUserId)

  const initialAllow = useMemo(
    () =>
      (detail?.permission_overrides ?? [])
        .filter((o) => o.effect === 'allow')
        .map((o) => o.permission_code),
    [detail],
  )
  const initialDeny = useMemo(
    () =>
      (detail?.permission_overrides ?? [])
        .filter((o) => o.effect === 'deny')
        .map((o) => o.permission_code),
    [detail],
  )

  const roleChangeDiff = useMemo(() => {
    if (!detail || !meta) return null
    const newCeiling = new Set(meta.role_ceilings[nextRole] ?? [])
    const oldDefaults = new Set(meta.role_defaults[detail.role] ?? [])
    const newDefaults = new Set(meta.role_defaults[nextRole] ?? [])
    const incompatibleOverrides = (detail.permission_overrides ?? [])
      .map((o) => o.permission_code)
      .filter((code) => !newCeiling.has(code))
    const gained = [...newDefaults].filter((c) => !oldDefaults.has(c))
    const lost = [...oldDefaults].filter((c) => !newDefaults.has(c))
    return { incompatibleOverrides, gainedCount: gained.length, lostCount: lost.length }
  }, [detail, meta, nextRole])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detail || savingProfile) return
    setSavingProfile(true)
    try {
      const updated = await updateEmployee(detail.id, {
        full_name: editName.trim(),
        email: editEmail.trim(),
        city: editCity.trim(),
      })
      setDetail(updated)
      setEditingProfile(false)
      toast.success('Employee profile updated')
      onUpdated()
      void loadActivity(1)
    } catch (err) {
      toast.error('Unable to update profile', { description: getApiErrorMessage(err) })
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSavePermissions = async (allow: string[], deny: string[], reason: string) => {
    if (!detail) return
    setSavingPerms(true)
    try {
      const updated = await updateEmployeePermissions(detail.id, { allow, deny, reason })
      setDetail(updated)
      toast.success('Permissions updated', {
        description: 'Effective permissions updated and active sessions revoked.',
      })
      onUpdated()
      void loadActivity(1)
    } catch (err) {
      toast.error('Unable to update permissions', { description: getApiErrorMessage(err) })
      throw err
    } finally {
      setSavingPerms(false)
    }
  }

  const handleChangeRole = async () => {
    if (!detail || roleSaving || nextRole === detail.role) return
    setRoleSaving(true)
    try {
      const updated = await changeEmployeeRole(detail.id, {
        role: nextRole,
        reason: roleReason.trim(),
      })
      setDetail(updated)
      setRoleDialogOpen(false)
      setRoleReason('')
      toast.success('Role updated', {
        description: `Role changed to ${updated.role_label} and active sessions revoked.`,
      })
      onUpdated()
      void loadActivity(1)
    } catch (err) {
      toast.error('Unable to change role', { description: getApiErrorMessage(err) })
    } finally {
      setRoleSaving(false)
    }
  }

  const handleResendInvite = async () => {
    if (!detail) return
    try {
      const res = await resendEmployeeInvite(detail.id)
      setDetail(res.employee)
      toast.success('Invitation queued', {
        description: `A fresh single-use invitation has been queued for ${res.employee.email}.`,
      })
      onUpdated()
      void loadActivity(1)
    } catch (err) {
      toast.error('Unable to resend invitation', { description: getApiErrorMessage(err) })
    }
  }

  const handleConfirmLifecycleAction = async (reason?: string) => {
    if (!detail || !confirmAction) return
    try {
      if (confirmAction === 'deactivate') {
        const updated = await deactivateEmployee(detail.id, { reason: reason ?? '' })
        setDetail(updated)
        toast.success('Employee deactivated', {
          description: 'Account disabled, pending invites revoked, and active sessions invalidated.',
        })
      } else if (confirmAction === 'activate') {
        const updated = await activateEmployee(detail.id, { reason: reason ?? '' })
        setDetail(updated)
        toast.success('Employee activated')
      } else if (confirmAction === 'revoke-invite') {
        const res = await revokeEmployeeInvite(detail.id, { reason: reason ?? '' })
        setDetail(res.employee)
        toast.success('Pending invitation revoked')
      } else if (confirmAction === 'revoke-sessions') {
        const updated = await revokeEmployeeSessions(detail.id, { reason: reason ?? '' })
        setDetail(updated)
        toast.success('Sessions revoked', {
          description: 'Open WebSocket connections are closed. REST and refresh tokens require a fresh sign-in.',
        })
      }
      onUpdated()
      void loadActivity(1)
    } catch (err) {
      toast.error('Action failed', { description: getApiErrorMessage(err) })
      throw err
    }
  }

  const activeCityAssignments = useMemo(
    () => (detail?.city_assignments ?? []).filter((a) => a.is_active),
    [detail],
  )
  const availableCitiesToAssign = useMemo(() => {
    const activeSet = new Set(activeCityAssignments.map((a) => a.city_name.toLowerCase()))
    return (meta?.service_cities ?? []).filter((c) => !activeSet.has(c.toLowerCase()))
  }, [activeCityAssignments, meta])

  useEffect(() => {
    setCityToAssign((prev) =>
      prev && availableCitiesToAssign.includes(prev) ? prev : (availableCitiesToAssign[0] ?? ''),
    )
  }, [availableCitiesToAssign])

  const handleConfirmAssignCity = async (notes?: string) => {
    if (!detail || !cityToAssign) return
    try {
      const res = await assignEmployeeCity(detail.id, {
        city_name: cityToAssign,
        notes: notes ?? '',
      })
      setDetail(res.employee)
      toast.success('City assigned', {
        description: `${res.assignment.city_name} access granted and active sessions rotated.`,
      })
      onUpdated()
      void loadActivity(1)
    } catch (err) {
      toast.error('Unable to assign city', { description: getApiErrorMessage(err) })
      throw err
    }
  }

  const handleConfirmRevokeCity = async (reason?: string) => {
    if (!detail || !revokeAssignmentTarget) return
    try {
      const res = await revokeEmployeeCity(detail.id, revokeAssignmentTarget.id, {
        reason: reason ?? '',
      })
      setDetail(res.employee)
      toast.success('City assignment revoked', {
        description: `${res.assignment.city_name} access removed and active sessions invalidated.`,
      })
      onUpdated()
      void loadActivity(1)
    } catch (err) {
      toast.error('Unable to revoke city assignment', { description: getApiErrorMessage(err) })
      throw err
    }
  }

  const accBadge = detail ? formatAccountStatus(detail.account_status) : null
  const invBadge = detail ? formatInvitationStatus(detail.invitation_status) : null

  return (
    <>
      <Sheet open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
        <SheetContent
          side="right"
          className="w-full max-w-[96vw] overflow-y-auto p-0 sm:max-w-[680px]"
        >
          <div className="sticky top-0 z-10 border-b border-border bg-card px-6 py-4 pr-12">
            <SheetTitle>{detail?.full_name || 'Employee details'}</SheetTitle>
            <SheetDescription>
              {detail
                ? `${detail.role_label} · ${detail.phone} · ${detail.email}`
                : 'Loading employee account details…'}
            </SheetDescription>
          </div>

          <div className="p-6">
            {loading && !detail ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-48 w-full" />
              </div>
            ) : error && !detail ? (
              <div className="space-y-3 rounded-xl border border-destructive/30 bg-[var(--status-danger-bg)] p-4 text-xs text-destructive">
                <div className="flex items-start gap-2 font-medium">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
                <Button variant="outline" size="sm" onClick={() => void loadDetail()}>
                  Retry
                </Button>
              </div>
            ) : detail ? (
              <Tabs value={tab} onValueChange={(v) => setTab(v as EmployeeDetailTab)}>
                <TabsList className="w-full justify-start overflow-x-auto">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  {detail.role === 'city_manager' ? (
                    <TabsTrigger value="cities">
                      Cities ({activeCityAssignments.length})
                    </TabsTrigger>
                  ) : null}
                  <TabsTrigger value="permissions">Permissions</TabsTrigger>
                  <TabsTrigger value="activity">Activity</TabsTrigger>
                  <TabsTrigger value="actions">Actions</TabsTrigger>
                </TabsList>

                {/* OVERVIEW */}
                <TabsContent value="overview" className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{detail.role_label}</Badge>
                    {accBadge ? <StatusBadge status={accBadge.label} tone={accBadge.tone} /> : null}
                    {invBadge ? (
                      <StatusBadge status={`Invite: ${invBadge.label}`} tone={invBadge.tone} />
                    ) : null}
                    {isSelf ? <Badge variant="info">Your account</Badge> : null}
                  </div>

                  <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Profile
                      </h3>
                      {!editingProfile ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingProfile(true)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit Info
                        </Button>
                      ) : null}
                    </div>

                    {editingProfile ? (
                      <form className="space-y-3" onSubmit={handleSaveProfile}>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label htmlFor="edit-emp-name" className="text-xs font-medium text-foreground">
                              Full name
                            </label>
                            <Input
                              id="edit-emp-name"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              required
                              disabled={savingProfile}
                            />
                          </div>
                          <div className="space-y-1">
                            <label htmlFor="edit-emp-email" className="text-xs font-medium text-foreground">
                              Email
                            </label>
                            <Input
                              id="edit-emp-email"
                              type="email"
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              required
                              disabled={savingProfile}
                            />
                          </div>
                          <div className="space-y-1">
                            <label htmlFor="edit-emp-city" className="text-xs font-medium text-foreground">
                              City
                            </label>
                            <Input
                              id="edit-emp-city"
                              value={editCity}
                              onChange={(e) => setEditCity(e.target.value)}
                              required
                              disabled={savingProfile}
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={savingProfile}
                            onClick={() => {
                              setEditingProfile(false)
                              setEditName(detail.full_name)
                              setEditEmail(detail.email)
                              setEditCity(detail.city)
                            }}
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </Button>
                          <Button type="submit" size="sm" disabled={savingProfile}>
                            <Check className="h-3.5 w-3.5" />
                            {savingProfile ? 'Saving…' : 'Save'}
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-2">
                        <div>
                          <dt className="text-muted-foreground">Phone</dt>
                          <dd className="font-medium text-foreground">{detail.phone}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Email</dt>
                          <dd className="font-medium text-foreground">{detail.email || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">City</dt>
                          <dd className="font-medium text-foreground">{detail.city || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Token Version</dt>
                          <dd className="font-mono font-medium text-foreground">v{detail.token_version}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Last Login</dt>
                          <dd className="font-medium text-foreground">{formatDateTime(detail.last_login)}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Account Created</dt>
                          <dd className="font-medium text-foreground">{formatDateTime(detail.created_at, '—')}</dd>
                        </div>
                      </dl>
                    )}
                  </div>

                  <div className="rounded-xl border border-border bg-card p-4 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Invitation & Lifecycle
                    </h3>
                    <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="text-muted-foreground">Invited By (Admin ID)</dt>
                        <dd className="font-mono text-foreground">{detail.invited_by || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Invitation Sent</dt>
                        <dd className="text-foreground">{formatDateTime(detail.invited_at, '—')}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Invitation Accepted</dt>
                        <dd className="text-foreground">
                          {formatDateTime(detail.invitation_accepted_at, 'Pending acceptance')}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Latest Invite Expiry</dt>
                        <dd className="text-foreground">
                          {detail.latest_invitation
                            ? formatDateTime(detail.latest_invitation.expires_at, '—')
                            : '—'}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {detail.deactivated_at || detail.deactivation_reason ? (
                    <div className="rounded-xl border border-destructive/30 bg-[var(--status-danger-bg)] p-4 text-xs space-y-1">
                      <p className="font-semibold text-destructive">Deactivation details</p>
                      <p className="text-foreground">
                        <strong>Deactivated:</strong> {formatDateTime(detail.deactivated_at, '—')}
                      </p>
                      <p className="text-foreground">
                        <strong>Reason:</strong> {detail.deactivation_reason || 'Not recorded'}
                      </p>
                    </div>
                  ) : null}

                  <div className="rounded-xl border border-border bg-muted/30 p-4 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-foreground">Access Summary</p>
                      <p className="text-muted-foreground">
                        {detail.effective_permissions.length} effective permissions ·{' '}
                        {detail.permission_overrides.length} individual overrides · role ceiling{' '}
                        {detail.role_ceiling.length}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setTab('permissions')}>
                      <Shield className="h-3.5 w-3.5" />
                      Manage Permissions
                    </Button>
                  </div>

                  {detail.role === 'city_manager' ? (
                    <div className="rounded-xl border border-border bg-card p-4 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-foreground flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-primary" />
                          City Scope Authorization
                        </p>
                        <p className="text-muted-foreground">
                          {activeCityAssignments.length > 0
                            ? `Authorized cities: ${activeCityAssignments.map((a) => a.city_name).join(', ')}`
                            : 'No active city assignments — portal access is fail-closed (403).'}
                        </p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => setTab('cities')}>
                        Manage Cities
                      </Button>
                    </div>
                  ) : null}
                </TabsContent>

                {/* CITIES (CITY MANAGER) */}
                {detail.role === 'city_manager' ? (
                  <TabsContent value="cities" className="space-y-4">
                    {activeCityAssignments.length === 0 ? (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                          No active city assignments. This City Manager will receive 403 Forbidden on all operational, dashboard, analytics, report, and support endpoints until a valid city is assigned.
                        </span>
                      </div>
                    ) : null}

                    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Grant City Assignment
                      </h3>
                      {(meta?.service_cities ?? []).length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          No active cities are configured in Service Zones.
                        </p>
                      ) : availableCitiesToAssign.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          All configured active Service Zone cities are already assigned to this City Manager.
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <Select value={cityToAssign} onValueChange={setCityToAssign}>
                            <SelectTrigger className="w-[220px]" aria-label="Select city to assign">
                              <SelectValue placeholder="Select service city" />
                            </SelectTrigger>
                            <SelectContent>
                              {availableCitiesToAssign.map((c) => (
                                <SelectItem key={c} value={c}>
                                  {c}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            type="button"
                            size="sm"
                            disabled={!cityToAssign || isSelf}
                            onClick={() => setConfirmAssignCity(true)}
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            Assign City
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Active Assignments ({activeCityAssignments.length})
                      </h3>
                      {activeCityAssignments.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No active assignments.</p>
                      ) : (
                        <div className="divide-y divide-border rounded-lg border border-border">
                          {activeCityAssignments.map((a) => (
                            <div
                              key={a.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-foreground">{a.city_name}</span>
                                  <StatusBadge status="Active" tone="approved" />
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                  Assigned {formatDateTime(a.assigned_at, '—')}
                                  {a.assigned_by_name ? ` by ${a.assigned_by_name}` : ''}
                                </p>
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="text-destructive border-destructive/30 hover:bg-[var(--status-danger-bg)]"
                                onClick={() => setRevokeAssignmentTarget(a)}
                              >
                                Revoke
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Assignment &amp; Revocation History ({(detail.city_assignments ?? []).length})
                      </h3>
                      {(detail.city_assignments ?? []).length === 0 ? (
                        <p className="text-xs text-muted-foreground">No assignment history recorded.</p>
                      ) : (
                        <div className="divide-y divide-border rounded-lg border border-border">
                          {(detail.city_assignments ?? []).map((a) => (
                            <div key={a.id} className="space-y-1 px-3.5 py-2.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-foreground">{a.city_name}</span>
                                <StatusBadge
                                  status={a.is_active ? 'Active' : 'Revoked'}
                                  tone={a.is_active ? 'approved' : 'rejected'}
                                />
                              </div>
                              <p className="text-[11px] text-muted-foreground">
                                Granted {formatDateTime(a.assigned_at, '—')}
                                {a.assigned_by_name ? ` by ${a.assigned_by_name}` : ''}
                                {a.revoked_at
                                  ? ` · Revoked ${formatDateTime(a.revoked_at, '—')}${a.revoked_by_name ? ` by ${a.revoked_by_name}` : ''}`
                                  : ''}
                              </p>
                              {a.notes ? (
                                <p className="text-[11px] text-foreground">Notes: {a.notes}</p>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>
                ) : null}

                {/* PERMISSIONS */}
                <TabsContent value="permissions">
                  {meta ? (
                    <PermissionEditor
                      meta={meta}
                      role={detail.role}
                      initialAllow={initialAllow}
                      initialDeny={initialDeny}
                      disabled={isSelf}
                      disabledNotice={
                        isSelf
                          ? 'Self-permission modification is disabled by security policy. Another active Super Admin must manage your overrides.'
                          : null
                      }
                      saving={savingPerms}
                      onSave={handleSavePermissions}
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground">Loading permission metadata…</p>
                  )}
                </TabsContent>

                {/* ACTIVITY */}
                <TabsContent value="activity" className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">
                      Audit history for this employee ({activityTotal || activityRows.length} entries)
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={activityLoading}
                      onClick={() => void loadActivity(activityPage)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Refresh
                    </Button>
                  </div>

                  {activityLoading && activityRows.length === 0 ? (
                    <Skeleton className="h-36 w-full" />
                  ) : activityRows.length === 0 ? (
                    <div className="rounded-xl border border-border bg-muted/30 p-6 text-center text-xs text-muted-foreground">
                      No audit events recorded for this employee yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-border rounded-xl border border-border bg-card">
                      {activityRows.map((log) => {
                        const reasonText =
                          typeof log.metadata?.reason === 'string' ? log.metadata.reason : ''
                        const roleTransition =
                          typeof log.metadata?.previous_role === 'string' &&
                          typeof log.metadata?.new_role === 'string'
                            ? `${log.metadata.previous_role} -> ${log.metadata.new_role}`
                            : ''
                        return (
                          <div key={log.id} className="space-y-1 px-4 py-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-foreground">
                                {formatAuditAction(log.action)}
                              </span>
                              <span className="text-[11px] text-muted-foreground">
                                {formatDateTime(log.created_at, '—')}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                              <span>
                                Actor:{' '}
                                <span className="font-mono text-foreground">
                                  {log.actor || 'System'}
                                </span>
                              </span>
                              {roleTransition ? <span>Transition: {roleTransition}</span> : null}
                            </div>
                            {reasonText ? (
                              <p className="text-[11px] text-foreground">Reason: {reasonText}</p>
                            ) : null}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {activityTotal > 20 ? (
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={activityPage <= 1 || activityLoading}
                        onClick={() => void loadActivity(activityPage - 1)}
                      >
                        Prev
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={activityPage * 20 >= activityTotal || activityLoading}
                        onClick={() => void loadActivity(activityPage + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  ) : null}
                </TabsContent>

                {/* ACTIONS */}
                <TabsContent value="actions" className="space-y-3">
                  {isSelf ? (
                    <div className="rounded-xl border border-amber-300/60 bg-[var(--status-warning-bg)] p-3.5 text-xs text-[var(--status-warning-text)]">
                      Self-deactivation, self-role changes, and self-permission edits are blocked to prevent administrative lockout.
                    </div>
                  ) : null}

                  <div className="divide-y divide-border rounded-xl border border-border bg-card">
                    {/* Role change */}
                    <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Change administrative role</p>
                        <p className="text-xs text-muted-foreground">
                          Updates role defaults, removes overrides outside the new ceiling, and revokes active sessions.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSelf}
                        onClick={() => {
                          setNextRole(detail.role as CanonicalAdminRoleCode)
                          setRoleDialogOpen(true)
                        }}
                      >
                        <UserCog className="h-3.5 w-3.5" />
                        Change Role
                      </Button>
                    </div>

                    {/* Invitation resend */}
                    {detail.invitation_accepted_at === null && !detail.is_blocked ? (
                      <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-xs font-semibold text-foreground">Resend invitation</p>
                          <p className="text-xs text-muted-foreground">
                            Revokes any previous open invitation token and queues a fresh 24-hour invite email.
                          </p>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => void handleResendInvite()}>
                          <MailCheck className="h-3.5 w-3.5" />
                          Resend Invite
                        </Button>
                      </div>
                    ) : null}

                    {/* Revoke pending invitation */}
                    {detail.invitation_status === 'pending' ? (
                      <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-xs font-semibold text-foreground">Revoke pending invitation</p>
                          <p className="text-xs text-muted-foreground">
                            Invalidates the active setup link immediately without activating the account.
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setConfirmAction('revoke-invite')}
                        >
                          <MailX className="h-3.5 w-3.5" />
                          Revoke Invite
                        </Button>
                      </div>
                    ) : null}

                    {/* Activate eligible account */}
                    {detail.account_status === 'inactive' && !detail.is_blocked ? (
                      <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-xs font-semibold text-foreground">Reactivate employee account</p>
                          <p className="text-xs text-muted-foreground">
                            {detail.invitation_accepted_at
                              ? 'Restores active portal login access for this employee.'
                              : 'Account must accept an invitation and set a password before activation.'}
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!detail.invitation_accepted_at}
                          onClick={() => setConfirmAction('activate')}
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Activate
                        </Button>
                      </div>
                    ) : null}

                    {/* Revoke sessions */}
                    <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Revoke active sessions</p>
                        <p className="text-xs text-muted-foreground">
                          Increments token version (currently v{detail.token_version}). Open WebSocket connections are closed, and access tokens, refresh tokens, and new handshakes require sign-in.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmAction('revoke-sessions')}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Revoke Sessions
                      </Button>
                    </div>

                    {/* Deactivate */}
                    {detail.account_status !== 'inactive' ? (
                      <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-xs font-semibold text-destructive">Deactivate account</p>
                          <p className="text-xs text-muted-foreground">
                            Disables login, revokes pending invitations, and invalidates active sessions. Last active Super Admin is protected.
                          </p>
                        </div>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={isSelf}
                          onClick={() => setConfirmAction('deactivate')}
                        >
                          <Power className="h-3.5 w-3.5" />
                          Deactivate
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </TabsContent>
              </Tabs>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      {/* Role change confirmation modal */}
      <Dialog open={roleDialogOpen} onOpenChange={(next) => (!next && !roleSaving ? setRoleDialogOpen(false) : undefined)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Change administrative role</DialogTitle>
            <DialogDescription>
              Reassigning {detail?.full_name} from <strong>{detail?.role_label}</strong> immediately revokes their active sessions.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="change-role-select" className="block font-medium text-foreground">
                New role
              </label>
              <Select
                value={nextRole}
                onValueChange={(v) => setNextRole(v as CanonicalAdminRoleCode)}
                disabled={roleSaving}
              >
                <SelectTrigger id="change-role-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(meta?.roles ?? []).map((r) => (
                    <SelectItem key={r.code} value={r.code}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-muted-foreground">
                {ROLE_DESCRIPTIONS[nextRole]}
              </p>
            </div>

            {roleChangeDiff && detail && nextRole !== detail.role ? (
              <div className="rounded-lg border border-border bg-accent/40 p-3 space-y-1 text-foreground">
                <p className="font-semibold">Impact preview</p>
                <p className="text-muted-foreground">
                  +{roleChangeDiff.gainedCount} permissions added by role defaults, −{roleChangeDiff.lostCount} removed.
                </p>
                {roleChangeDiff.incompatibleOverrides.length > 0 ? (
                  <p className="text-amber-700 dark:text-amber-400">
                    Incompatible overrides will be removed:{' '}
                    <span className="font-mono">{roleChangeDiff.incompatibleOverrides.join(', ')}</span>
                  </p>
                ) : null}
                <p className="text-muted-foreground">
                  Open WebSocket connections are closed. Access tokens, refresh tokens, and new handshakes require sign-in.
                </p>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="change-role-reason" className="block font-medium text-foreground">
                Reason (optional)
              </label>
              <Input
                id="change-role-reason"
                value={roleReason}
                onChange={(e) => setRoleReason(e.target.value)}
                placeholder="Reason for role reassignment…"
                disabled={roleSaving}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={roleSaving}
              onClick={() => setRoleDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={roleSaving || !detail || nextRole === detail.role}
              onClick={() => void handleChangeRole()}
            >
              {roleSaving ? 'Updating Role…' : 'Confirm Role Change'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lifecycle confirmation dialogs */}
      <ConfirmDialog
        open={confirmAction === 'deactivate'}
        title={`Deactivate ${detail?.full_name ?? 'employee'}?`}
        description="This immediately blocks Admin Portal login, revokes pending invitations, and invalidates active tokens. Last active Super Admin accounts cannot be deactivated."
        confirmLabel="Deactivate Employee"
        tone="danger"
        withReason
        reasonLabel="Deactivation reason (required)"
        reasonPlaceholder="Enter why this account is being deactivated…"
        onConfirm={handleConfirmLifecycleAction}
        onClose={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'activate'}
        title={`Reactivate ${detail?.full_name ?? 'employee'}?`}
        description="Restores Admin Portal access for this employee using their existing role and overrides."
        confirmLabel="Activate Employee"
        onConfirm={handleConfirmLifecycleAction}
        onClose={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'revoke-invite'}
        title={`Revoke pending invitation for ${detail?.full_name ?? 'employee'}?`}
        description="The existing password-setup link will immediately stop working. You can issue a new invite later if needed."
        confirmLabel="Revoke Invitation"
        tone="danger"
        onConfirm={handleConfirmLifecycleAction}
        onClose={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'revoke-sessions'}
        title={`Revoke active sessions for ${detail?.full_name ?? 'employee'}?`}
        description="Increments token version, closes open WebSocket connections, and invalidates REST access tokens and refresh tokens."
        confirmLabel="Revoke Sessions"
        tone="danger"
        onConfirm={handleConfirmLifecycleAction}
        onClose={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAssignCity}
        title={`Assign ${cityToAssign || 'city'} to ${detail?.full_name ?? 'City Manager'}?`}
        description="Grants authoritative City Manager data visibility for this city, invalidates scope caches, and rotates active employee sessions."
        confirmLabel="Confirm City Assignment"
        withReason
        reasonRequired={false}
        reasonLabel="Assignment notes (optional)"
        reasonPlaceholder="Optional reason or operational note…"
        onConfirm={handleConfirmAssignCity}
        onClose={() => setConfirmAssignCity(false)}
      />

      <ConfirmDialog
        open={revokeAssignmentTarget !== null}
        title={`Revoke ${revokeAssignmentTarget?.city_name ?? 'city'} from ${detail?.full_name ?? 'City Manager'}?`}
        description="Immediately removes access to this city's records, invalidates scope caches, and rotates active employee sessions."
        confirmLabel="Revoke City Access"
        tone="danger"
        withReason
        reasonRequired={false}
        reasonLabel="Revocation reason (optional)"
        reasonPlaceholder="Reason for revoking city assignment…"
        onConfirm={handleConfirmRevokeCity}
        onClose={() => setRevokeAssignmentTarget(null)}
      />
    </>
  )
}
