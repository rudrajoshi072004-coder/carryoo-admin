import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import { getApiErrorMessage } from '@/api/client'
import { acceptEmployeeInvitation } from '@/api/services/adminUsers'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'

function CarryooLogo() {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs"
        aria-hidden
      >
        <span className="text-base font-extrabold italic tracking-tight">C</span>
      </div>
      <span className="text-[20px] font-bold tracking-tight text-foreground">Carryoo</span>
    </div>
  )
}

const INVITE_TOKEN_STORAGE_KEY = 'carryoo.accept-invite.token'

function clearStoredInviteToken() {
  try {
    window.sessionStorage.removeItem(INVITE_TOKEN_STORAGE_KEY)
  } catch {
    // Storage can be unavailable. The address bar is already cleared.
  }
}

function isTerminalInviteRejection(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('response' in error)) return false
  const response = (error as { response?: { status?: number; data?: { detail?: unknown } } }).response
  return response?.status === 400 && response.data?.detail === 'Invalid or expired invitation token.'
}

function readInviteToken(): string {
  if (typeof window === 'undefined') return ''
  const params = new URLSearchParams(window.location.search)
  const fromUrl = (params.get('token') ?? '').trim()
  if (fromUrl) {
    try {
      window.sessionStorage.setItem(INVITE_TOKEN_STORAGE_KEY, fromUrl)
    } catch {
      // The current page still holds the token when session storage is unavailable.
    }
    return fromUrl
  }
  try {
    return (window.sessionStorage.getItem(INVITE_TOKEN_STORAGE_KEY) ?? '').trim()
  } catch {
    return ''
  }
}

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password123',
  '12345678',
  '123456789',
  'qwerty123',
  'admin123',
  'welcome1',
  'carryoo123',
])

export default function AcceptInvite() {
  const navigate = useNavigate()

  // Keep the token in tab session storage so a refresh still works after the URL is cleared.
  const [inviteToken] = useState<string>(readInviteToken)

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    const meta = document.createElement('meta')
    meta.name = 'referrer'
    meta.content = 'no-referrer'
    document.head.appendChild(meta)
    if (window.location.search.includes('token=')) {
      window.history.replaceState(null, '', window.location.pathname)
    }
    return () => {
      meta.remove()
    }
  }, [])

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const checks = useMemo(() => {
    const trimmed = password.trim()
    const hasMinLength = password.length >= 8
    const hasNonBlank = trimmed.length > 0
    const notOnlyDigits = password.length === 0 || !/^\d+$/.test(password)
    const notCommon = password.length === 0 || !COMMON_WEAK_PASSWORDS.has(password.toLowerCase())
    const matchesConfirm = password.length > 0 && password === confirmPassword
    return {
      hasMinLength,
      hasNonBlank,
      notOnlyDigits,
      notCommon,
      matchesConfirm,
      canSubmit: hasMinLength && hasNonBlank && notOnlyDigits && notCommon && matchesConfirm,
    }
  }, [password, confirmPassword])

  useEffect(() => {
    if (!successMessage) return
    const timer = window.setTimeout(() => {
      navigate('/login', { replace: true })
    }, 3500)
    return () => window.clearTimeout(timer)
  }, [navigate, successMessage])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting || !inviteToken) return
    setError(null)

    if (!checks.hasMinLength || !checks.hasNonBlank) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (!checks.notOnlyDigits) {
      setError('Password cannot be entirely numeric.')
      return
    }
    if (!checks.matchesConfirm) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const res = await acceptEmployeeInvitation(inviteToken, password)
      try {
        window.sessionStorage.removeItem(INVITE_TOKEN_STORAGE_KEY)
      } catch {
        // Acceptance already succeeded. The address bar no longer contains the token.
      }
      setPassword('')
      setConfirmPassword('')
      setSuccessMessage(res.detail || 'Invitation accepted. Please sign in on the Admin Portal.')
    } catch (err) {
      if (isTerminalInviteRejection(err)) {
        clearStoredInviteToken()
      }
      setError(getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-foreground sm:px-6">
      <div className="mb-6">
        <CarryooLogo />
      </div>

      <Card className="w-full max-w-[460px] rounded-2xl border-border bg-card shadow-[var(--cy-shadow-md)]">
        <CardContent className="space-y-5 p-7 sm:p-8">
          <div className="space-y-1">
            <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-primary">
              <KeyRound className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Set employee password
            </h1>
            <p className="text-sm text-muted-foreground">
              Complete your Carryoo Admin Portal invitation to activate your account.
            </p>
          </div>

          {!inviteToken && !successMessage ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-[var(--status-danger-bg)] px-3.5 py-3 text-xs font-medium text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  This invitation link is missing a token or has already been cleared. Request a new invitation link from your Super Admin.
                </span>
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link to="/login" replace onClick={() => clearStoredInviteToken()}>
                  Return to Login
                </Link>
              </Button>
            </div>
          ) : successMessage ? (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-emerald-300/60 bg-[var(--status-success-bg)] px-3.5 py-3 text-xs font-medium text-[var(--status-success-text)]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-1">
                  <p className="font-semibold">Account activated</p>
                  <p>{successMessage}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Redirecting to Admin Portal sign in…
              </p>
              <Button className="w-full" onClick={() => navigate('/login', { replace: true })}>
                Continue to Sign In
              </Button>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-xs font-medium text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="invite-password"
                  className="block text-[13px] font-semibold text-foreground"
                >
                  New password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  <Input
                    id="invite-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={submitting}
                    className="h-11 pl-10 pr-10 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="invite-confirm-password"
                  className="block text-[13px] font-semibold text-foreground"
                >
                  Confirm password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  <Input
                    id="invite-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    disabled={submitting}
                    className="h-11 pl-10 pr-10 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs space-y-1.5">
                <p className="font-semibold text-foreground">Password requirements</p>
                <ul className="space-y-1 text-muted-foreground">
                  <li className={checks.hasMinLength ? 'text-emerald-600 dark:text-emerald-400 font-medium' : undefined}>
                    {checks.hasMinLength ? '✓ ' : '• '}At least 8 characters
                  </li>
                  <li className={password && checks.notOnlyDigits ? 'text-emerald-600 dark:text-emerald-400 font-medium' : undefined}>
                    {password && checks.notOnlyDigits ? '✓ ' : '• '}Cannot be entirely numeric
                  </li>
                  <li className={password && checks.notCommon ? 'text-emerald-600 dark:text-emerald-400 font-medium' : undefined}>
                    {password && checks.notCommon ? '✓ ' : '• '}Not a commonly used password or matching your personal details
                  </li>
                  <li className={checks.matchesConfirm ? 'text-emerald-600 dark:text-emerald-400 font-medium' : undefined}>
                    {checks.matchesConfirm ? '✓ ' : '• '}Matches confirmation password
                  </li>
                </ul>
              </div>

              <Button
                type="submit"
                disabled={submitting || !checks.canSubmit}
                className="h-11 w-full text-sm font-semibold"
              >
                {submitting ? 'Setting password…' : 'Set Password & Activate'}
              </Button>
            </form>
          )}

          <Separator />

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Single-use invitation token
            </span>
            <Link
              to="/login"
              replace
              onClick={() => clearStoredInviteToken()}
              className="font-medium text-primary hover:underline"
            >
              Return to Login
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
