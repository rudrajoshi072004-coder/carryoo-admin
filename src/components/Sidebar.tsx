import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  UserRound,
  ShoppingBag,
  Route,
  MapPinned,
  Compass,
  CreditCard,
  RotateCcw,
  ShieldCheck,
  Wallet,
  FileText,
  Car,
  Tags,
  Gift,
  Sparkles,
  TicketPercent,
  Headphones,
  BarChart3,
  FileBarChart,
  Bell,
  Settings,
  Shield,
  ShieldAlert,
  History,
  ScrollText,
  Star,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { prefetchRoute } from '@/lib/prefetch'
import { useAdminLanguage } from '@/i18n/LanguageContext'
import type { AdminNavKey } from '@/i18n/catalog'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'

interface MenuItem {
  label: string
  path: string
  icon: LucideIcon
  permission: string
  anyPermissions?: string[]
}
interface MenuGroup {
  heading: string
  items: MenuItem[]
}

const menuGroups: MenuGroup[] = [
  {
    heading: 'Operations',
    items: [
      { label: 'Dashboard', path: '/', icon: LayoutDashboard, permission: 'dashboard.view' },
      { label: 'Orders', path: '/orders', icon: ShoppingBag, permission: 'orders.view' },
      { label: 'Trips', path: '/trips', icon: Route, permission: 'trips.view' },
      { label: 'Live Tracking', path: '/live-tracking', icon: MapPinned, permission: 'tracking.view' },
      { label: 'Zonal Maps', path: '/zonal-maps', icon: Compass, permission: 'zones.view' },
    ],
  },
  {
    heading: 'Fleet & Users',
    items: [
      { label: 'Drivers', path: '/drivers', icon: Users, permission: 'drivers.view' },
      { label: 'Driver Ratings', path: '/driver-ratings', icon: Star, permission: 'ratings.view' },
      { label: 'Customers', path: '/customers', icon: UserRound, permission: 'customers.view' },
      { label: 'Documents', path: '/documents', icon: FileText, permission: 'documents.view' },
      { label: 'Vehicle Types', path: '/vehicles', icon: Car, permission: 'vehicles.view' },
      { label: 'Fleet Owners', path: '/fleet-owners', icon: Car, permission: 'vehicles.view' },
      { label: 'Abuse', path: '/abuse', icon: ShieldAlert, permission: 'abuse.view' },
    ],
  },
  {
    heading: 'Finance & Growth',
    items: [
      { label: 'Payments', path: '/payments', icon: CreditCard, permission: 'payments.view' },
      { label: 'Refunds', path: '/refunds', icon: RotateCcw, permission: 'refunds.view' },
      { label: 'Reconciliation', path: '/reconciliation', icon: ShieldCheck, permission: 'reconciliation.view' },
      { label: 'Wallet', path: '/wallet', icon: Wallet, permission: 'wallet.view' },
      { label: 'GST Invoices', path: '/gst-invoices', icon: FileBarChart, permission: 'gst.view' },
      { label: 'Pricing', path: '/pricing', icon: Tags, permission: 'pricing.view' },
      { label: 'Driver Offers', path: '/driver-offers', icon: Sparkles, permission: 'offers.view' },
      {
        label: 'Coupons',
        path: '/coupons',
        icon: TicketPercent,
        permission: 'offers.view',
        anyPermissions: ['offers.view', 'payments.view'],
      },
      { label: 'Incentives', path: '/incentives', icon: Gift, permission: 'incentives.view' },
    ],
  },
  {
    heading: 'Analytics & System',
    items: [
      { label: 'Analytics', path: '/analytics', icon: BarChart3, permission: 'analytics.view' },
      { label: 'Reports', path: '/reports', icon: FileBarChart, permission: 'reports.view' },
      { label: 'Support', path: '/support', icon: Headphones, permission: 'support.view' },
      { label: 'Notifications', path: '/notifications', icon: Bell, permission: 'notifications.view' },
      { label: 'Action history', path: '/action-history', icon: History, permission: 'action_history.view' },
      { label: 'Admin Users', path: '/admin-users', icon: Shield, permission: 'admin_users.view' },
      { label: 'System Logs', path: '/system-logs', icon: ScrollText, permission: 'system_logs.view' },
      { label: 'Settings', path: '/settings', icon: Settings, permission: 'settings.view' },
    ],
  },
]

const localizedKeys: Partial<Record<string, AdminNavKey>> = {
  '/': 'dashboard',
  '/drivers': 'drivers',
  '/customers': 'customers',
  '/abuse': 'abuse',
  '/action-history': 'history',
  '/orders': 'orders',
  '/trips': 'trips',
  '/live-tracking': 'live',
  '/payments': 'payments',
  '/wallet': 'wallet',
  '/documents': 'documents',
  '/vehicles': 'vehicles',
  '/pricing': 'pricing',
  '/incentives': 'incentives',
  '/support': 'support',
  '/analytics': 'analytics',
  '/reports': 'reports',
  '/notifications': 'notifications',
  '/settings': 'settings',
  '/admin-users': 'admins',
  '/system-logs': 'logs',
}

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}

function SidebarNavContent({
  collapsed,
  onToggle,
  onNavigateItem,
  isMobile = false,
}: {
  collapsed: boolean
  onToggle?: () => void
  onNavigateItem?: () => void
  isMobile?: boolean
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout, hasPermission } = useAuth()
  const { t } = useAdminLanguage()
  const isCompact = !isMobile && collapsed
  const visibleGroups = menuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        item.anyPermissions
          ? item.anyPermissions.some((perm) => hasPermission(perm))
          : hasPermission(item.permission),
      ),
    }))
    .filter((group) => group.items.length > 0)

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border px-4">
          <div className={cn('flex min-w-0 items-center gap-3', isCompact && 'justify-center')}>
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary text-sm font-bold text-sidebar-primary-foreground shadow-xs"
              aria-hidden
            >
              C
            </div>
            {!isCompact ? (
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[15px] font-semibold leading-tight tracking-tight text-sidebar-foreground">
                  Carryoo
                </span>
                <span className="truncate text-[11px] font-medium text-muted-foreground">
                  Admin Panel
                </span>
              </div>
            ) : null}
          </div>
          {!isMobile && onToggle ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggle}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} />
              )}
            </Button>
          ) : null}
        </div>

        {/* Scrollable Navigation */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3" aria-label="Main navigation">
          <div className="space-y-4">
            {visibleGroups.map((group) => (
              <div key={group.heading} className="space-y-1">
                {!isCompact ? (
                  <p className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.heading}
                  </p>
                ) : (
                  <Separator className="my-1.5" />
                )}
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon
                    const label = localizedKeys[item.path]
                      ? t(localizedKeys[item.path]!)
                      : item.label
                    const isActive =
                      item.path === '/'
                        ? location.pathname === '/'
                        : location.pathname.startsWith(item.path)

                    const linkEl = (
                      <NavLink
                        to={item.path}
                        end={item.path === '/'}
                        onClick={onNavigateItem}
                        onMouseEnter={() => prefetchRoute(item.path)}
                        onFocus={() => prefetchRoute(item.path)}
                        className={cn(
                          'group flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13.5px] font-medium transition-colors',
                          isCompact && 'justify-center px-2',
                          isActive
                            ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                            : 'text-muted-foreground hover:bg-muted/80 hover:text-sidebar-foreground',
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-[18px] w-[18px] shrink-0 transition-colors',
                            isActive
                              ? 'text-sidebar-primary'
                              : 'text-muted-foreground group-hover:text-sidebar-foreground',
                          )}
                          strokeWidth={1.75}
                        />
                        {!isCompact ? <span className="truncate">{label}</span> : null}
                      </NavLink>
                    )

                    return (
                      <li key={item.path}>
                        {isCompact ? (
                          <Tooltip>
                            <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                            <TooltipContent side="right">{label}</TooltipContent>
                          </Tooltip>
                        ) : (
                          linkEl
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        {/* Footer Profile & Logout */}
        <div className="shrink-0 border-t border-sidebar-border p-2.5 space-y-1.5">
          {!isCompact ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-muted/60 px-2.5 py-2">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-xs font-semibold text-sidebar-primary-foreground"
                aria-hidden
              >
                {(user?.phone ?? 'A').replace(/\D/g, '').slice(-2) || 'A'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-sidebar-foreground">
                  {user?.phone ?? 'Admin'}
                </p>
                <p className="truncate text-[11px] capitalize text-muted-foreground">
                  {user?.role ?? 'admin'}
                </p>
              </div>
            </div>
          ) : null}

          {isCompact ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="w-full text-muted-foreground hover:bg-[var(--status-danger-bg)] hover:text-destructive"
                  onClick={() => {
                    logout()
                    navigate('/login')
                  }}
                  aria-label={t('logout')}
                >
                  <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">{t('logout')}</TooltipContent>
            </Tooltip>
          ) : (
            <Button
              variant="ghost"
              className="w-full justify-start gap-3 px-2.5 text-[13.5px] font-medium text-muted-foreground hover:bg-[var(--status-danger-bg)] hover:text-destructive"
              onClick={() => {
                logout()
                navigate('/login')
              }}
            >
              <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span>{t('logout')}</span>
            </Button>
          )}
        </div>
      </div>
    </TooltipProvider>
  )
}
export default function Sidebar({
  collapsed,
  onToggle,
  mobileOpen,
  onMobileClose,
}: SidebarProps) {
  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out lg:block',
          collapsed ? 'w-[72px]' : 'w-[260px]',
        )}
      >
        <SidebarNavContent collapsed={collapsed} onToggle={onToggle} />
      </aside>

      {/* Mobile Sheet Drawer */}
      <Sheet open={mobileOpen} onOpenChange={(open) => (!open ? onMobileClose() : undefined)}>
        <SheetContent side="left" className="w-[272px] p-0" hideClose>
          <SheetTitle className="sr-only">Carryoo Navigation</SheetTitle>
          <SidebarNavContent
            collapsed={false}
            isMobile
            onNavigateItem={onMobileClose}
          />
        </SheetContent>
      </Sheet>
    </>
  )
}

export function MobileMenuButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="outline"
      size="icon"
      onClick={onClick}
      aria-label="Open menu"
      className="h-9 w-9 lg:hidden"
    >
      <Menu className="h-[18px] w-[18px]" strokeWidth={1.75} />
    </Button>
  )
}