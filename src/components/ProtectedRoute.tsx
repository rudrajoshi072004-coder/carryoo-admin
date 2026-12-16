import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Button } from './ui/button'
import { Card, CardContent } from './ui/card'
import { Skeleton } from './ui'

export default function ProtectedRoute() {
  const { isAuthenticated, isAdmin, loading, canAccessRoute, allowedRoutes, hasPermission } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  if (loading) {
    return (
      <div className="auth-loading">
        <Skeleton variant="card" style={{ width: 280, height: 48 }} />
      </div>
    )
  }

  if (!isAuthenticated || !isAdmin) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  const normalizedPath =
    location.pathname.length > 1 && location.pathname.endsWith('/')
      ? location.pathname.slice(0, -1)
      : location.pathname

  const routePermitted =
    canAccessRoute(location.pathname) &&
    (!normalizedPath.startsWith('/admin-users') || hasPermission('admin_users.view'))

  if (!routePermitted) {
    const fallbackRoute = allowedRoutes.find((route) => route !== normalizedPath) ?? null
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <Card className="w-full max-w-md border-[var(--cy-border)] bg-[var(--cy-surface)]">
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-[var(--cy-text)]">Access Denied</h2>
              <p className="text-sm text-[var(--cy-text-muted)]">
                Your role does not have permission to view this page. Contact a Super Admin if you need access.
              </p>
            </div>
            {fallbackRoute ? (
              <Button variant="outline" onClick={() => navigate(fallbackRoute)}>
                {fallbackRoute === '/' ? 'Go to Dashboard' : 'Go to Permitted Page'}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>
    )
  }

  return <Outlet />
}
