import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, CheckCircle2, KeyRound, Mail } from 'lucide-react'
import { getApiErrorMessage } from '@/api/client'
import { requestAdminPasswordRecovery } from '@/api/services/auth'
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

function isRetryable(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('response' in error)) return true
  const status = (error as { response?: { status?: number } }).response?.status
  return status == null || status >= 500
}

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  const [confirmation, setConfirmation] = useState<string | null>(null)

  const submit = async () => {
    const trimmed = email.trim()
    if (!trimmed || submitting) return
    setError(null)
    setCanRetry(false)
    setSubmitting(true)
    try {
      const message = await requestAdminPasswordRecovery(trimmed)
      setConfirmation(message)
    } catch (err) {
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
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Forgot password</h1>
            <p className="text-sm text-muted-foreground">
              Enter the email address registered on your Carryoo Admin Portal account.
            </p>
          </div>

          {confirmation ? (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-accent px-3.5 py-3 text-sm text-foreground"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{confirmation}</span>
              </div>
              <Button asChild className="h-11 w-full text-sm font-semibold">
                <Link to="/login">Return to login</Link>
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
                <label htmlFor="recovery-email" className="block text-[13px] font-semibold text-foreground">
                  Registered email
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  <Input
                    id="recovery-email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    disabled={submitting}
                    className="h-11 pl-10 text-sm"
                  />
                </div>
              </div>
              <Button type="submit" disabled={submitting} className="h-11 w-full text-sm font-semibold">
                {submitting ? 'Sending…' : canRetry ? 'Try again' : 'Send reset instructions'}
              </Button>
              <p className="text-center text-[13px] text-muted-foreground">
                <Link to="/login" className="font-semibold text-primary hover:underline">
                  Return to login
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
