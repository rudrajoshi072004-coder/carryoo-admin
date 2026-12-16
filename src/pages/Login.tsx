import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  CalendarDays,
  Eye,
  EyeOff,
  Headphones,
  Lock,
  Phone,
  ShieldCheck,
  Truck,
} from 'lucide-react'
import loginPanelBg from '@/assets/login-panel-bg.jpg'
import { useAuth } from '@/context/AuthContext'
import { consumeSessionNotice, getApiErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'

const FEATURES = [
  {
    icon: Truck,
    title: 'Fleet management',
    description: 'Monitor vehicles, availability, and operations.',
  },
  {
    icon: CalendarDays,
    title: 'Bookings',
    description: 'View, manage, and track transport bookings.',
  },
  {
    icon: Headphones,
    title: 'Support operations',
    description: 'Handle requests, issues, and day-to-day support.',
  },
] as const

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

export default function Login() {
  const { login, isAuthenticated, isAdmin } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sessionNotice, setSessionNotice] = useState<string | null>(() => consumeSessionNotice())

  useEffect(() => {
    const notice = consumeSessionNotice()
    if (notice) setSessionNotice(notice)
  }, [location.key])

  if (isAuthenticated && isAdmin) {
    return <Navigate to={from} replace />
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setSessionNotice(null)
    setSubmitting(true)
    try {
      await login(phone.trim(), password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-card text-foreground lg:flex-row">
      {/* Left Brand & Operations Panel (~49% on desktop) */}
      <section className="relative hidden overflow-hidden bg-[#EEF5FF] dark:bg-slate-900 lg:flex lg:w-[49%] lg:flex-col lg:justify-start">
        {/* Bundled background illustration anchored to bottom — non-interactive CSS layer */}
        <div
          aria-hidden="true"
          onContextMenu={(e) => e.preventDefault()}
          className="pointer-events-none absolute inset-0 select-none bg-[length:100%_auto] bg-bottom bg-no-repeat dark:opacity-25"
          style={{ backgroundImage: `url(${loginPanelBg})` }}
        />

        <div className="relative z-10 mx-auto w-full max-w-[540px] px-10 pt-8 pb-6 xl:px-14 xl:pt-10">
          <CarryooLogo />

          <div className="mt-7 space-y-2.5">
            <h1 className="text-[28px] font-bold leading-[1.18] tracking-[-0.025em] text-foreground xl:text-[32px]">
              Operations dashboard for admin and employee access
            </h1>
            <p className="text-[14px] leading-relaxed text-[#475569] dark:text-muted-foreground xl:text-[15px]">
              Manage fleet, bookings, and support operations—all in one place.
            </p>
          </div>

          <ul className="mt-6 space-y-3.5">
            {FEATURES.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.title} className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-100/90 bg-white/95 text-primary shadow-xs dark:border-slate-700 dark:bg-slate-800/90">
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold leading-snug text-foreground">
                      {item.title}
                    </p>
                    <p className="text-[12.5px] leading-snug text-[#475569] dark:text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      {/* Right Unified Sign-In Panel (~51% on desktop) */}
      <main className="flex flex-1 flex-col items-center justify-center bg-background px-4 py-8 sm:px-8 lg:w-[51%] lg:bg-card">
        {/* Mobile Brand Header */}
        <div className="mb-6 lg:hidden">
          <CarryooLogo />
        </div>

        <Card className="w-full max-w-[460px] rounded-2xl border-border bg-card shadow-[var(--cy-shadow-md)]">
          <CardContent className="space-y-5 p-7 sm:p-9">
            <div className="space-y-1">
              <h2 className="text-[26px] font-bold leading-tight tracking-[-0.02em] text-foreground">
                Welcome back
              </h2>
              <p className="text-[14px] text-muted-foreground">
                Sign in to continue to Carryoo Admin.
              </p>
            </div>

            <form className="space-y-4" onSubmit={handleSubmit}>
              {sessionNotice && !error ? (
                <div
                  role="status"
                  className="rounded-xl border border-amber-300/60 bg-[var(--status-warning-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-warning-text)]"
                >
                  {sessionNotice}
                </div>
              ) : null}

              {error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-destructive/30 bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-xs font-medium text-destructive"
                >
                  {error}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="login-phone"
                  className="block text-[13px] font-semibold text-foreground"
                >
                  Phone number
                </label>
                <div className="relative">
                  <Phone
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  <Input
                    id="login-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="Enter your phone number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    disabled={submitting}
                    className="h-11 pl-10 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-[13px] font-semibold text-foreground"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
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
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex justify-end">
                <Link to="/forgot-password" className="text-[13px] font-semibold text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>

              <Button
                type="submit"
                disabled={submitting}
                className="h-11 w-full text-sm font-semibold"
              >
                {submitting ? 'Signing in…' : 'Sign In'}
              </Button>
            </form>

            <Separator />

            <p className="text-center text-[13px] text-muted-foreground">
              Need help? Contact your system administrator.
            </p>

            <div className="flex items-start gap-3 rounded-xl border border-border bg-accent/60 p-3.5 dark:bg-muted/40">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-xs">
                <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-foreground">Secure access</p>
                <p className="text-muted-foreground">
                  Your session is protected with role-based permissions.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
