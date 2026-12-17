import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { toast } from 'sonner'
import ProtectedRoute from '@/components/ProtectedRoute'
import { AuthProvider } from '@/context/AuthContext'
import DashboardLayout from '@/layouts/DashboardLayout'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { initAdminMonitoring } from '@/lib/monitoring'
import { subscribeChunkRecoveryBlocked } from '@/lib/chunkRecovery'
import { AdminLanguageProvider } from '@/i18n/LanguageContext'
import { Toaster } from '@/components/ui/sonner'
import { DashboardSkeleton } from '@/components/shared/LoadingSkeleton'

const Login = lazy(() => import('@/pages/Login'))
const AcceptInvite = lazy(() => import('@/pages/AcceptInvite'))
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'))
const ResetPassword = lazy(() => import('@/pages/ResetPassword'))
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Drivers = lazy(() => import('@/pages/Drivers'))
const DriverRatings = lazy(() => import('@/pages/DriverRatings'))
const Customers = lazy(() => import('@/pages/Customers'))
const Abuse = lazy(() => import('@/pages/Abuse'))
const ActionHistory = lazy(() => import('@/pages/ActionHistory'))
const Orders = lazy(() => import('@/pages/Orders'))
const Trips = lazy(() => import('@/pages/Trips'))
const LiveTracking = lazy(() => import('@/pages/LiveTracking'))
const ZonalMaps = lazy(() => import('@/pages/ZonalMaps'))
const Payments = lazy(() => import('@/pages/Payments'))
const Refunds = lazy(() => import('@/pages/Refunds'))
const Reconciliation = lazy(() => import('@/pages/Reconciliation'))
const Wallet = lazy(() => import('@/pages/Wallet'))
const Documents = lazy(() => import('@/pages/Documents'))
const Vehicles = lazy(() => import('@/pages/Vehicles'))
const FleetOwners = lazy(() => import('@/pages/FleetOwners'))
const Pricing = lazy(() => import('@/pages/Pricing'))
const DriverOffers = lazy(() => import('@/pages/DriverOffers'))
const Coupons = lazy(() => import('@/pages/Coupons'))
const Incentives = lazy(() => import('@/pages/Incentives'))
const Support = lazy(() => import('@/pages/Support'))
const Analytics = lazy(() => import('@/pages/Analytics'))
const Reports = lazy(() => import('@/pages/Reports'))
const Notifications = lazy(() => import('@/pages/Notifications'))
const Settings = lazy(() => import('@/pages/Settings'))
const AdminUsers = lazy(() => import('@/pages/AdminUsers'))
const GstInvoices = lazy(() => import('@/pages/GstInvoices'))
const SystemLogs = lazy(() => import('@/pages/SystemLogs'))

initAdminMonitoring()

function ChunkRecoveryToastListener() {
  useEffect(() => {
    return subscribeChunkRecoveryBlocked((reason) => {
      const description =
        reason === 'unsaved_work'
          ? 'Save your current changes, then refresh to load the latest Admin update.'
          : reason === 'offline'
            ? 'You are offline. Reconnect and refresh to load this page.'
            : 'A newer Admin build is available. Click Refresh to reload.'
      toast.info('Admin update available', {
        id: 'admin-chunk-update',
        description,
        duration: 12000,
        action: {
          label: 'Refresh',
          onClick: () => window.location.reload(),
        },
      })
    })
  }, [])
  return null
}

export default function App() {
  return (
    <ErrorBoundary>
      <AdminLanguageProvider>
        <AuthProvider>
          <ChunkRecoveryToastListener />
          <Toaster />
          <BrowserRouter>
            <Suspense
              fallback={
                <div className="p-6">
                  <DashboardSkeleton />
                </div>
              }
            >
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/accept-invite" element={<AcceptInvite />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route element={<ProtectedRoute />}>
                  <Route element={<DashboardLayout />}>
                    <Route index element={<Dashboard />} />
                    <Route path="drivers" element={<Drivers />} />
                    <Route path="driver-ratings" element={<DriverRatings />} />
                    <Route path="customers" element={<Customers />} />
                    <Route path="abuse" element={<Abuse />} />
                    <Route path="action-history" element={<ActionHistory />} />
                    <Route path="orders" element={<Orders />} />
                    <Route path="trips" element={<Trips />} />
                    <Route path="live-tracking" element={<LiveTracking />} />
                    <Route path="zonal-maps" element={<ZonalMaps />} />
                    <Route path="payments" element={<Payments />} />
                    <Route path="refunds" element={<Refunds />} />
                    <Route path="reconciliation" element={<Reconciliation />} />
                    <Route path="wallet" element={<Wallet />} />
                    <Route path="documents" element={<Documents />} />
                    <Route path="vehicles" element={<Vehicles />} />
                    <Route path="fleet-owners" element={<FleetOwners />} />
                    <Route path="pricing" element={<Pricing />} />
                    <Route path="driver-offers" element={<DriverOffers />} />
                    <Route path="coupons" element={<Coupons />} />
                    <Route path="incentives" element={<Incentives />} />
                    <Route path="support" element={<Support />} />
                    <Route path="analytics" element={<Analytics />} />
                    <Route path="reports" element={<Reports />} />
                    <Route path="notifications" element={<Notifications />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="admin-users" element={<AdminUsers />} />
                    <Route path="gst-invoices" element={<GstInvoices />} />
                    <Route path="system-logs" element={<SystemLogs />} />
                  </Route>
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </AdminLanguageProvider>
    </ErrorBoundary>
  )
}
