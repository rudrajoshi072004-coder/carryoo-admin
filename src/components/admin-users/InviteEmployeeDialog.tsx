import { useEffect, useState } from 'react'
import { AlertCircle, ChevronDown, ChevronRight, Mail, MapPin } from 'lucide-react'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/api/client'
import { createEmployee } from '@/api/services/adminUsers'
import type { AdminUsersMeta, CanonicalAdminRoleCode, EmployeeInviteResponse } from '@/api/types'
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
import { PermissionEditor } from './PermissionEditor'
import { ROLE_DESCRIPTIONS } from './roleCatalog'

type InviteEmployeeDialogProps = {
  open: boolean
  meta: AdminUsersMeta | null
  onClose: () => void
  onCreated: (result: EmployeeInviteResponse) => void
}

export function InviteEmployeeDialog({
  open,
  meta,
  onClose,
  onCreated,
}: InviteEmployeeDialogProps) {
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<CanonicalAdminRoleCode>('ops_admin')
  const [city, setCity] = useState('')
  const [assignedCities, setAssignedCities] = useState<string[]>([])
  const [showPerms, setShowPerms] = useState(false)
  const [overrides, setOverrides] = useState<{ allow: string[]; deny: string[] }>({
    allow: [],
    deny: [],
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setFullName('')
      setPhone('')
      setEmail('')
      setRole('ops_admin')
      setCity('')
      setAssignedCities([])
      setShowPerms(false)
      setOverrides({ allow: [], deny: [] })
      setSubmitting(false)
      setError(null)
    }
  }, [open])

  const handleRoleChange = (nextRole: CanonicalAdminRoleCode) => {
    setRole(nextRole)
    setOverrides({ allow: [], deny: [] })
    if (nextRole !== 'city_manager') {
      setAssignedCities([])
    }
  }

  const toggleAssignedCity = (cityName: string) => {
    setAssignedCities((prev) =>
      prev.includes(cityName) ? prev.filter((c) => c !== cityName) : [...prev, cityName],
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError(null)

    const cleanName = fullName.trim()
    const cleanPhone = phone.trim()
    const cleanEmail = email.trim()

    if (cleanName.length < 2) {
      setError('Full name must be at least 2 characters.')
      return
    }
    if (!cleanPhone) {
      setError('Phone number is required.')
      return
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('A valid email address is required.')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        full_name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        role,
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(role === 'city_manager' ? { assigned_cities: assignedCities } : {}),
        ...(overrides.allow.length > 0 || overrides.deny.length > 0
          ? { permissions: overrides }
          : {}),
      }
      const created = await createEmployee(payload)
      toast.success('Employee created and invitation queued', {
        description: `An invitation has been queued for ${created.employee.email}. The employee must set their password via the invite link.`,
      })
      onCreated(created)
      onClose()
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (!next && !submitting ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Invite Employee</DialogTitle>
          <DialogDescription>
            Create an internal Admin Portal employee account and queue a single-use password setup invitation.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={handleSubmit}>
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-[var(--status-danger-bg)] px-3 py-2.5 text-xs font-medium text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="invite-full-name" className="block text-xs font-medium text-foreground">
                Full name
              </label>
              <Input
                id="invite-full-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Asha Kulkarni"
                required
                disabled={submitting}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="invite-phone" className="block text-xs font-medium text-foreground">
                Phone number
              </label>
              <Input
                id="invite-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+9198XXXXXXXX"
                required
                disabled={submitting}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="invite-email" className="block text-xs font-medium text-foreground">
                Work email address
              </label>
              <Input
                id="invite-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@carryoo.in"
                required
                disabled={submitting}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="invite-city" className="block text-xs font-medium text-foreground">
                Office city (profile metadata only)
              </label>
              <Input
                id="invite-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Nashik"
                disabled={submitting}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="invite-role" className="block text-xs font-medium text-foreground">
              Administrative role
            </label>
            <Select
              value={role}
              onValueChange={(val) => handleRoleChange(val as CanonicalAdminRoleCode)}
              disabled={submitting}
            >
              <SelectTrigger id="invite-role">
                <SelectValue placeholder="Select administrative role" />
              </SelectTrigger>
              <SelectContent>
                {(meta?.roles ?? []).map((r) => (
                  <SelectItem key={r.code} value={r.code}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              {ROLE_DESCRIPTIONS[role]}
            </p>
          </div>

          {role === 'city_manager' ? (
            <div className="space-y-2 rounded-xl border border-border bg-card p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  Authorized City Assignments
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {assignedCities.length} selected
                </span>
              </div>
              {(meta?.service_cities ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No active service cities configured in Service Zones. Create an active Service Zone first.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(meta?.service_cities ?? []).map((sc) => {
                    const selected = assignedCities.includes(sc)
                    return (
                      <button
                        key={sc}
                        type="button"
                        disabled={submitting}
                        onClick={() => toggleAssignedCity(sc)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-foreground hover:bg-muted'
                        }`}
                      >
                        {sc}
                      </button>
                    )
                  })}
                </div>
              )}
              {assignedCities.length === 0 ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    No authorized city selected. Without an active city assignment, this City Manager will be denied portal data access (403) until assigned.
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="rounded-lg border border-border bg-accent/40 px-3 py-2 text-xs text-muted-foreground flex items-start gap-2">
            <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>
              Passwords are never set by administrators. The employee will receive an invitation link to create their own password and activate their account.
            </span>
          </div>

          {meta ? (
            <div className="rounded-xl border border-border">
              <button
                type="button"
                onClick={() => setShowPerms((prev) => !prev)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-muted/50 cursor-pointer"
              >
                <span>Optional individual permissions (bounded by role ceiling)</span>
                {showPerms ? (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
              {showPerms ? (
                <div className="border-t border-border p-3.5">
                  <PermissionEditor
                    meta={meta}
                    role={role}
                    initialAllow={overrides.allow}
                    initialDeny={overrides.deny}
                    mode="embedded"
                    disabled={submitting}
                    onOverridesChange={setOverrides}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Queuing Invitation…' : 'Create & Queue Invite'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
