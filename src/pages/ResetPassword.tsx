import { useLayoutEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Lock } from 'lucide-react'
import { getApiErrorMessage } from '@/api/client'
import { resetAdminPassword } from '@/api/services/auth'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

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

const RESET_TOKEN_STORAGE_KEY = 'carryoo.reset-password.token'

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

function clearStoredResetToken() {
  try {
    window.sessionStorage.removeItem(RESET_TOKEN_STORAGE_KEY)
  } catch {
    // Storage can be unavailable. The address bar is already cleared.
  }
}

function readResetToken(): string {
  if (typeof window === 'undefined') return ''
  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash
  const token = (new URLSearchParams(hash).get('token') ?? '').trim()
  if (token) {
    try {
      window.sessionStorage.setItem(RESET_TOKEN_STORAGE_KEY, token)
    } catch {
      // The current page still holds the token when session storage is unavailable.
    }
    return token
  }
  try {
    return (window.sessionStorage.getItem(RESET_TOKEN_STORAGE_KEY) ?? '').trim()
  } catch {
    return ''
  }
}

function isTerminalResetRejection(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('response' in error)) return false
  const response = (error as { response?: { status?: number; data?: { detail?: unknown } } }).response
  return response?.status === 400 && response.data?.detail === 'Invalid or expired password reset token.'
}

function isRetryable(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('response' in error)) return true
  const status = (error as { response?: { status?: number } }).response?.status
  return status == null || status >= 500
}

export default function ResetPassword() {
  const navigate = useNavigate()
  const [resetToken] = useState<string>(readResetToken)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    const meta = document.createElement('meta')
    meta.name = 'referrer'
    meta.content = 'no-referrer'
    document.head.appendChild(meta)
    if (window.location.search.includes('token=') || window.location.hash.includes('token=')) {
      window.history.replaceState(null, '', window.location.pathname)
    }
    return () => {
      meta.remove()
    }
  }, [])

  const checks = useMemo(() => {
    const trimmed = password.trim()
    return {
      hasMinLength: password.length >= 8,
      hasNonBlank: trimmed.length > 0,
      notOnlyDigits: password.length === 0 || !/^\d+$/.test(password),
      notCommon: password.length === 0 || !COMMON_WEAK_PASSWORDS.has(password.toLowerCase()),
      matchesConfirm: password.length > 0 && password === confirmPassword,
    }
  }, [password, confirmPassword])

  const canSubmit =
    checks.hasMinLength && checks.hasNonBlank && checks.notOnlyDigits && checks.notCommon && checks.matchesConfirm

  const submit = async () => {
    if (submitting || !resetToken) return
    setError(null)
    setCanRetry(false)
    if (!checks.hasMinLength || !checks.hasNonBlank) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (!checks.notOnlyDigits) {
      setError('Password cannot be entirely numeric.')
      return
    }
    if (!checks.notCommon) {
      setError('Choose a less common password.')
      return
    }
    if (!checks.matchesConfirm) {
      setError('Passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      const message = await resetAdminPassword(resetToken, password)
      clearStoredResetToken()
      setPassword('')
      setConfirmPassword('')
      setSuccessMessage(message)
    } catch (err) {
      if (isTerminalResetRejection(err)) {
        clearStoredResetToken()
      }
      setCanRetry(isRetryable(err))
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
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Reset password</h1>
            <p className="text-sm text-muted-foreground">
              Choose a new password for your Carryoo Admin Portal account. You will sign in again after it is saved.
            </p>
          </div>

          {successMessage ? (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-accent px-3.5 py-3 text-sm text-foreground"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{successMessage}</span>
              </div>
              <Button className="h-11 w-full text-sm font-semibold" onClick={() => navigate('/login', { replace: true })}>
                Return to login
              </Button>
            </div>
          ) : !resetToken ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-[var(--status-danger-bg)] px-3.5 py-3 text-xs font-medium text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>This reset link is missing a token or has already been cleared. Request a new reset email.</span>
              </div>
              <Button asChild variant="outline" className="h-11 w-full">
                <Link to="/forgot-password">Request a new link</Link>
              </Button>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                void submit()
              }}
            >
              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-[var(--status-danger-bg)] px-3.5 py-3 text-xs font-medium text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}
              <div className="space-y-1.5">
                <label htmlFor="reset-password" className="block text-[13px] font-semibold text-foreground">
                  New password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  <Input
                    id="reset-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    disabled={submitting}
                    className="h-11 pl-10 pr-10 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reset-password-confirm" className="block text-[13px] font-semibold text-foreground">
                  Confirm password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  <Input
                    id="reset-password-confirm"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                    disabled={submitting}
                    className="h-11 pl-10 pr-10 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((value) => !value)}
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <ul className="space-y-1 text-xs text-muted-foreground">
                <li>At least 8 characters</li>
                <li>Not only numbers</li>
                <li>Not a common password</li>
              </ul>
              <Button type="submit" disabled={submitting || !canSubmit} className="h-11 w-full text-sm font-semibold">
                {submitting ? 'Saving…' : canRetry ? 'Try again' : 'Update password'}
              </Button>
              <p className="text-center text-[13px] text-muted-foreground">
                <Link
                  to="/login"
                  className="font-semibold text-primary hover:underline"
                  onClick={() => clearStoredResetToken()}
                >
                  Cancel and return to login
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
