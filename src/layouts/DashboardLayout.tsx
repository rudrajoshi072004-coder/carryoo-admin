import { useEffect, useMemo, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  ChevronDown,
  LogOut,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Sun,
} from 'lucide-react'
import {
  fetchAdminNotifications,
  markAdminNotificationRead,
  type AdminNotificationItem,
} from '@/api/services/gstInvoices'
import Sidebar, { MobileMenuButton } from '@/components/Sidebar'
import { useSidebarState } from '@/components/useSidebarState'
import { useAuth } from '@/context/AuthContext'
import { startAdminSessionSocket } from '@/realtime/adminSessionSocket'
import { getRoleLabel } from '@/utils/adminRoles'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

const pageTitles: Record<string, string> = {
  '/': 'Dashboard',
  '/drivers': 'Drivers',
  '/driver-ratings': 'Driver Ratings',
  '/customers': 'Customers',
  '/abuse': 'Abuse',
  '/action-history': 'Action history',
  '/orders': 'Orders',
  '/trips': 'Trips',
  '/live-tracking': 'Live Tracking',
  '/zonal-maps': 'Zonal Maps & Polygons',
  '/payments': 'Payments',
  '/refunds': 'Refunds',
  '/reconciliation': 'Financial reconciliation',
  '/wallet': 'Wallet',
  '/documents': 'Documents',
  '/vehicles': 'Vehicle Types',
  '/fleet-owners': 'Fleet Owners',
  '/pricing': 'Pricing',
  '/driver-offers': 'Driver Offers',
  '/incentives': 'Incentives',
  '/support': 'Support',
  '/analytics': 'Analytics',
  '/reports': 'Reports',
  '/notifications': 'Notifications',
  '/gst-invoices': 'GST Invoices',
  '/settings': 'Settings',
  '/admin-users': 'Admin Users',
  '/system-logs': 'System Logs',
}

function formatCurrentDate() {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date())
}

export default function DashboardLayout() {
  const {
    collapsed,
    mobileOpen,
    toggleCollapsed,
    openMobile,
    closeMobile,
  } = useSidebarState()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout, hasPermission, isAdmin } = useAuth()
  const canViewSettings = hasPermission('settings.view')
  const canViewNotifications = hasPermission('notifications.view')
  const canViewSupport = hasPermission('support.view')
  const roleDisplay = getRoleLabel(user?.role)
  const title = pageTitles[location.pathname] ?? 'Carryoo Admin'
  const [searchQuery, setSearchQuery] = useState('')
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('carryoo-theme')
    return saved === 'dark' ? 'dark' : 'light'
  })
  const currentDate = useMemo(() => formatCurrentDate(), [])

  const [unreadNotifications, setUnreadNotifications] = useState(0)
  const [personalAlerts, setPersonalAlerts] = useState<AdminNotificationItem[]>([])

  useEffect(() => {
    if (!isAdmin) return
    return startAdminSessionSocket()
  }, [isAdmin, user?.id])
  useEffect(() => {
    if (!isAdmin) {
      setUnreadNotifications(0)
      setPersonalAlerts([])
      return
    }
    let cancelled = false
    const loadUnread = () => {
      void fetchAdminNotifications({ page_size: 5 })
        .then((res) => {
          if (!cancelled) {
            setUnreadNotifications(res.unread_count ?? 0)
            setPersonalAlerts(res.results ?? [])
          }
        })
        .catch(() => {})
    }
    loadUnread()
    window.addEventListener('carryoo:notifications-updated', loadUnread)
    return () => {
      cancelled = true
      window.removeEventListener('carryoo:notifications-updated', loadUnread)
    }
  }, [isAdmin, location.pathname])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('carryoo-theme', theme)
  }, [theme])

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const q = searchQuery.trim().toLowerCase()
    if (!q) return
    if (q.startsWith('cry-') || q.includes('order')) navigate('/orders')
    else if (q.startsWith('drv-') || q.includes('driver')) navigate('/drivers')
    else if (q.includes('customer') || q.includes('cust')) navigate('/customers')
    else if (q.includes('wallet') || q.includes('payout')) navigate('/wallet')
    else if (q.includes('ticket') || q.includes('support')) navigate('/support')
    else navigate('/orders')
  }

  const avatarInitials = (user?.phone ?? 'A').replace(/\D/g, '').slice(-2) || 'A'

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Sidebar
        collapsed={collapsed}
        onToggle={toggleCollapsed}
        mobileOpen={mobileOpen}
        onMobileClose={closeMobile}
      />

      <div
        className={cn(
          'flex min-h-screen flex-col transition-[padding-left] duration-200 ease-out',
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-[260px]',
        )}
      >
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <MobileMenuButton onClick={openMobile} />
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
                {title}
              </h2>
              <p className="hidden text-xs text-muted-foreground sm:block">{currentDate}</p>
            </div>
          </div>

          <form
            className="hidden max-w-md flex-1 md:block"
            onSubmit={handleGlobalSearch}
          >
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden
              />
              <Input
                type="search"
                placeholder="Search drivers, customers, orders, vehicles…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Global search"
                className="h-9 bg-background pl-9 pr-3"
              />
            </div>
          </form>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="h-9 w-9 text-muted-foreground hover:text-foreground"
            >
              {theme === 'dark' ? (
                <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} />
              ) : (
                <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )}
            </Button>

            {canViewSettings ? (
              <Button
                variant="ghost"
                size="icon"
                asChild
                className="hidden h-9 w-9 text-muted-foreground hover:text-foreground sm:inline-flex"
              >
                <Link to="/settings" aria-label="Settings" title="Settings">
                  <Settings className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </Link>
              </Button>
            ) : null}

            {isAdmin ? (
              canViewNotifications ? (
                <Button
                  variant="ghost"
                  size="icon"
                  asChild
                  className="relative h-9 w-9 text-muted-foreground hover:text-foreground"
                >
                  <Link to="/notifications" aria-label="Notifications" title="Notifications">
                    <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
                    {unreadNotifications > 0 ? (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                        {unreadNotifications > 99 ? '99+' : unreadNotifications}
                      </span>
                    ) : null}
                  </Link>
                </Button>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="relative h-9 w-9 text-muted-foreground hover:text-foreground"
                      aria-label="Personal notifications"
                      title="Personal notifications"
                    >
                      <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
                      {unreadNotifications > 0 ? (
                        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                          {unreadNotifications > 99 ? '99+' : unreadNotifications}
                        </span>
                      ) : null}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-72">
                    <DropdownMenuLabel>Personal notifications</DropdownMenuLabel>
                    {personalAlerts.length === 0 ? (
                      <DropdownMenuItem disabled>No personal alerts</DropdownMenuItem>
                    ) : (
                      personalAlerts.map((alert) => (
                        <DropdownMenuItem
                          key={alert.id}
                          onSelect={() => {
                            void markAdminNotificationRead(alert.id).then(() => {
                              window.dispatchEvent(new Event('carryoo:notifications-updated'))
                            })
                          }}
                        >
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate text-foreground">{alert.title}</span>
                            <span className="truncate text-[11px] text-muted-foreground">{alert.message}</span>
                          </span>
                        </DropdownMenuItem>
                      ))
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )
            ) : null}

            {canViewSupport ? (
              <Button
                variant="ghost"
                size="icon"
                asChild
                className="hidden h-9 w-9 text-muted-foreground hover:text-foreground sm:inline-flex"
              >
                <Link to="/support" aria-label="Support" title="Support">
                  <MessageSquare className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </Link>
              </Button>
            ) : null}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-xl border border-border bg-card px-2 py-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                    aria-hidden
                  >
                    {avatarInitials}
                  </span>
                  <span className="hidden flex-col sm:flex">
                    <span className="text-xs font-semibold leading-tight text-foreground">
                      {user?.name || user?.phone || 'Admin'}
                    </span>
                    <span className="text-[11px] leading-tight text-muted-foreground">
                      {roleDisplay}
                    </span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>
                  <div className="flex flex-col">
                    <span className="text-foreground">{user?.name || user?.phone || 'Admin'}</span>
                    <span className="text-[11px] font-normal text-muted-foreground">
                      {roleDisplay}
                    </span>
                  </div>
                </DropdownMenuLabel>
                {canViewSettings || canViewNotifications ? (
                  <>
                    <DropdownMenuSeparator />
                    {canViewSettings ? (
                      <DropdownMenuItem onSelect={() => navigate('/settings')}>
                        <Settings className="h-4 w-4 text-muted-foreground" />
                        Settings
                      </DropdownMenuItem>
                    ) : null}
                    {canViewNotifications ? (
                      <DropdownMenuItem onSelect={() => navigate('/notifications')}>
                        <Bell className="h-4 w-4 text-muted-foreground" />
                        Notifications
                      </DropdownMenuItem>
                    ) : null}
                  </>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    logout()
                    navigate('/login')
                  }}
                  className="text-destructive focus:bg-[var(--status-danger-bg)] focus:text-destructive"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
