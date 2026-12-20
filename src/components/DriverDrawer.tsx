import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Star,
  Phone,
  Mail,
  MapPin,
  Wallet,
  Car,
  FileText,
  UserRound,
  Building2,
  Activity,
  Route,
  Radio,
  Download,
  Eye,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import type { Driver, DriverDocument, DriverTrip } from '@/data/driversData'
import DocumentPreviewModal from '@/components/DocumentPreviewModal'
import { fetchDriverBookingsAdmin } from '@/api/services/adminData'
import { verifyPortalDriverSecureId } from '@/api/services/portal'
import { bookingToDrawerTrip, downloadDriverDetailCsv } from '@/lib/driverExport'
import { invalidateCache } from '@/lib/queryCache'
import { UserBlockPanel } from '@/components/UserBlockPanel'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface DriverDrawerProps {
  driver: Driver | null
  open: boolean
  onClose: () => void
  onApproveKyc?: (driver: Driver) => void | Promise<void>
  approvingKyc?: boolean
}

function formatWallet(amount: number) {
  return `₹${amount.toLocaleString('en-IN')}`
}

export default function DriverDrawer({
  driver,
  open,
  onClose,
  onApproveKyc,
  approvingKyc = false,
}: DriverDrawerProps) {
  const [trips, setTrips] = useState<DriverTrip[]>([])
  const [tripsLoading, setTripsLoading] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [previewDoc, setPreviewDoc] = useState<DriverDocument | null>(null)
  const [checksOverride, setChecksOverride] = useState<Driver['verificationChecks'] | null>(null)
  const [checkBusy, setCheckBusy] = useState<string | null>(null)

  const verificationChecks = checksOverride ?? driver?.verificationChecks ?? []

  useEffect(() => {
    setChecksOverride(null)
  }, [driver?.id])

  const handleSecureIdAction = async (
    payload:
      | { action: 'retry'; service_type: string }
      | { action: 'manual_review'; check_id: string; status: 'verified' | 'mismatch' | 'failed'; note?: string },
    busyKey: string,
  ) => {
    if (!driver) return
    setCheckBusy(busyKey)
    try {
      const res = await verifyPortalDriverSecureId(driver.id, payload)
      setChecksOverride(res.verification_checks)
      toast.success('Verification updated')
    } catch (err) {
      toast.error('Verification action failed', {
        description: err instanceof Error ? err.message : 'Could not update verification',
      })
    } finally {
      setCheckBusy(null)
    }
  }

  useEffect(() => {
    if (!open || !driver) {
      setTrips([])
      return
    }
    let cancelled = false
    setTripsLoading(true)
    fetchDriverBookingsAdmin(driver)
      .then((bookings) => {
        if (!cancelled) setTrips(bookings.map(bookingToDrawerTrip))
      })
      .catch(() => {
        if (!cancelled) setTrips(driver.recentTrips)
      })
      .finally(() => {
        if (!cancelled) setTripsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, driver])

  const handleDownload = async () => {
    if (!driver || downloading) return
    setDownloading(true)
    try {
      invalidateCache('GET:/bookings')
      const result = await downloadDriverDetailCsv(driver)
      toast.success('Driver data downloaded', {
        description: result.trips
          ? `${result.trips} trip${result.trips === 1 ? '' : 's'} plus profile details saved as CSV.`
          : 'Profile details saved. No trips found for this driver yet.',
      })
    } catch (err) {
      toast.error('Download failed', {
        description: err instanceof Error ? err.message : 'Could not fetch this driver’s trips.',
      })
    } finally {
      setDownloading(false)
    }
  }

  if (!driver) return null

  const visibleTrips = trips.length ? trips : driver.recentTrips
  const displayId = driver.displayId ?? `DRV-${driver.id.replace(/-/g, '').slice(-6).toUpperCase()}`

  return (
    <>
      <Sheet open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
        <SheetContent side="right" className="w-full max-w-2xl p-0 sm:w-[600px]">
          {/* Header */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-5 py-4 pr-12">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar className="h-11 w-11">
                <AvatarFallback
                  style={{ backgroundColor: `${driver.accent}18`, color: driver.accent }}
                >
                  {driver.initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <SheetTitle className="truncate text-base">{driver.name}</SheetTitle>
                  {driver.isFavorite ? <Badge variant="warning">Favorite</Badge> : null}
                </div>
                <SheetDescription className="font-mono text-xs">{displayId}</SheetDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={driver.status} tone={driver.status} />
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={handleDownload}
                disabled={downloading}
                title="Download all driver data as CSV"
                aria-label="Download all driver data as CSV"
              >
                <Download className="h-3.5 w-3.5" />
              </Button>
            </div>
          </header>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {driver.userId ? <UserBlockPanel userId={driver.userId} /> : null}

            {/* Quick actions bar */}
            <div className="flex flex-wrap items-center gap-2">
              {driver.status === 'Pending KYC' && onApproveKyc ? (
                <Button size="sm" disabled={approvingKyc} onClick={() => onApproveKyc(driver)}>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {approvingKyc ? 'Approving…' : 'Approve KYC'}
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={handleDownload} disabled={downloading}>
                <Download className="h-3.5 w-3.5" />
                {downloading ? 'Downloading…' : 'Download CSV'}
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link
                  to={
                    driver.status === 'Online' || driver.status === 'Busy'
                      ? `/live-tracking?filter=active&driver=${encodeURIComponent(driver.id)}`
                      : `/live-tracking?driver=${encodeURIComponent(driver.id)}`
                  }
                  onClick={onClose}
                >
                  <Radio className="h-3.5 w-3.5" />
                  {driver.status === 'Online' || driver.status === 'Busy'
                    ? 'View live location'
                    : 'Open live map'}
                </Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link
                  to={`/driver-ratings?driver_id=${encodeURIComponent(driver.id)}`}
                  onClick={onClose}
                  className="text-primary"
                >
                  <Star className="h-3.5 w-3.5" />
                  View Customer Feedback →
                </Link>
              </Button>
            </div>

            <Tabs defaultValue="profile">
              <TabsList className="w-full justify-start overflow-x-auto">
                <TabsTrigger value="profile">Profile</TabsTrigger>
                <TabsTrigger value="kyc">KYC & Vehicle</TabsTrigger>
                <TabsTrigger value="trips">Trips & Wallet</TabsTrigger>
                <TabsTrigger value="activity">Performance</TabsTrigger>
              </TabsList>

              <TabsContent value="profile" className="space-y-4">
                {(driver.status === 'New' || driver.status === 'Pending KYC') && (
                  <p className="rounded-xl border border-border bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
                    {driver.status === 'New'
                      ? 'New registration — onboarding not completed yet.'
                      : 'Onboarding submitted — KYC review pending.'}
                  </p>
                )}

                <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <UserRound className="h-3.5 w-3.5" /> Contact & Profile
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] text-muted-foreground">Phone</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                        {driver.driverPhone || driver.phone}
                      </p>
                    </div>
                    {driver.accountPhone && driver.accountPhone !== (driver.driverPhone || driver.phone) ? (
                      <div>
                        <p className="text-[11px] text-muted-foreground">Login phone</p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-foreground">
                          <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                          {driver.accountPhone}
                        </p>
                      </div>
                    ) : null}
                    <div>
                      <p className="text-[11px] text-muted-foreground">Email</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                        {driver.email}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">City</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                        {driver.city}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Joined</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">{driver.joined}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Experience</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">{driver.experience}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Rating</p>
                      <p className="mt-0.5 flex items-center gap-1 text-sm font-medium text-foreground tabular-nums">
                        {driver.rating > 0 ? (
                          <>
                            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                            {driver.rating.toFixed(2)}
                            {driver.ratingCount ? ` (${driver.ratingCount})` : ''}
                          </>
                        ) : (
                          'Not rated yet'
                        )}
                      </p>
                    </div>
                  </div>
                </section>

                <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" /> Emergency Contact
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <p className="text-[11px] text-muted-foreground">Name</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">{driver.emergencyContact.name}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Relation</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">{driver.emergencyContact.relation}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Phone</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">{driver.emergencyContact.phone}</p>
                    </div>
                  </div>
                </section>

                <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Building2 className="h-3.5 w-3.5" /> Bank Details
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] text-muted-foreground">Account name</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">{driver.bankDetails.accountName}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Bank</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">{driver.bankDetails.bank}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Account</p>
                      <p className="mt-0.5 font-mono text-xs text-foreground">{driver.bankDetails.accountNumber}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">IFSC</p>
                      <p className="mt-0.5 font-mono text-xs text-foreground">{driver.bankDetails.ifsc}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">UPI</p>
                      <p className="mt-0.5 font-mono text-xs text-foreground">{driver.bankDetails.upi}</p>
                    </div>
                  </div>
                </section>
              </TabsContent>

              <TabsContent value="kyc" className="space-y-4">
                <section className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="border-b border-border px-4 py-3">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <FileText className="h-3.5 w-3.5" /> KYC Documents
                    </h3>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Type</TableHead>
                        <TableHead>Number</TableHead>
                        <TableHead>Expiry</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Preview</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {driver.documents.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center text-xs text-muted-foreground">
                            No KYC documents uploaded yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        driver.documents.map((doc) => (
                          <TableRow key={doc.id || doc.type}>
                            <TableCell className="text-xs font-medium">{doc.type}</TableCell>
                            <TableCell className="font-mono text-xs text-muted-foreground">{doc.number}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{doc.expiry}</TableCell>
                            <TableCell>
                              <StatusBadge status={doc.status} tone={doc.status} />
                            </TableCell>
                            <TableCell className="text-right">
                              {doc.fileUrl ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setPreviewDoc(doc)}
                                  aria-label={`Preview ${doc.type}`}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  View
                                </Button>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </section>

                <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <ShieldCheck className="h-3.5 w-3.5" /> Automated Verification (Cashfree Secure ID)
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      Ops Admin retains final KYC approval
                    </span>
                  </div>
                  {verificationChecks.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No automated Secure ID checks recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {verificationChecks.map((chk) => (
                        <div
                          key={chk.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-2.5"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold uppercase">
                                {chk.service_type.replace(/_/g, ' ')}
                              </span>
                              <StatusBadge status={chk.status} tone={chk.status} />
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {chk.provider_reference ? `Ref: ${chk.provider_reference} • ` : ''}
                              Attempts: {chk.attempt_count}
                              {chk.verified_at ? ` • Verified: ${new Date(chk.verified_at).toLocaleDateString('en-IN')}` : ''}
                              {chk.document_expiry ? ` • Expiry: ${chk.document_expiry}` : ''}
                              {chk.name_match_score ? ` • Name match: ${chk.name_match_score}%` : ''}
                            </div>
                            {chk.mismatch_reason ? (
                              <p className="text-[11px] font-medium text-amber-600">{chk.mismatch_reason}</p>
                            ) : null}
                            {chk.error_code ? (
                              <p className="text-[11px] font-medium text-destructive">Code: {chk.error_code}</p>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={checkBusy !== null}
                              onClick={() =>
                                void handleSecureIdAction(
                                  { action: 'retry', service_type: chk.service_type },
                                  `retry-${chk.id}`,
                                )
                              }
                            >
                              {checkBusy === `retry-${chk.id}` ? 'Retrying…' : 'Retry'}
                            </Button>
                            {chk.status !== 'verified' ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={checkBusy !== null}
                                onClick={() =>
                                  void handleSecureIdAction(
                                    {
                                      action: 'manual_review',
                                      check_id: chk.id,
                                      status: 'verified',
                                      note: 'Verified manually by Ops Admin',
                                    },
                                    `manual-${chk.id}`,
                                  )
                                }
                              >
                                {checkBusy === `manual-${chk.id}` ? 'Saving…' : 'Mark Verified'}
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Car className="h-3.5 w-3.5" /> Vehicle Details
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] text-muted-foreground">Make / Model</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">
                        {driver.vehicleDetails.make} {driver.vehicleDetails.model}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Plate</p>
                      <p className="mt-0.5 font-mono text-xs font-medium text-foreground">
                        {driver.vehicleDetails.plate}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Year / Color</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">
                        {driver.vehicleDetails.year} · {driver.vehicleDetails.color}
                      </p>
                    </div>
                    {driver.vehicleDetails.fuelType ? (
                      <div>
                        <p className="text-[11px] text-muted-foreground">Fuel</p>
                        <p className="mt-0.5 text-sm font-medium text-foreground">
                          {driver.vehicleDetails.fuelType}
                        </p>
                      </div>
                    ) : null}
                    <div>
                      <p className="text-[11px] text-muted-foreground">Insurance</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">
                        {driver.vehicleDetails.insurance}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Fitness</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">
                        {driver.vehicleDetails.fitness}
                      </p>
                    </div>
                  </div>
                </section>
              </TabsContent>

              <TabsContent value="trips" className="space-y-4">
                <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <Wallet className="h-3.5 w-3.5" /> Wallet
                    </h3>
                    <span className="text-lg font-bold tabular-nums text-foreground">
                      {formatWallet(driver.wallet)}
                    </span>
                  </div>
                  <ul className="divide-y divide-border">
                    {driver.walletHistory.map((item) => (
                      <li
                        key={`${item.label}-${item.time}`}
                        className="flex items-center justify-between py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-foreground">{item.label}</p>
                          <p className="text-[11px] text-muted-foreground">{item.time}</p>
                        </div>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            item.type === 'credit' ? 'text-emerald-600' : 'text-destructive'
                          }`}
                        >
                          {item.amount}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <Route className="h-3.5 w-3.5" /> Trips
                    </h3>
                    <span className="text-xs text-muted-foreground">
                      {tripsLoading
                        ? 'Loading trips…'
                        : `${(trips.length || driver.trips).toLocaleString('en-IN')} trips`}
                    </span>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Trip</TableHead>
                        <TableHead>Route</TableHead>
                        <TableHead className="text-right">Fare</TableHead>
                        <TableHead className="text-right">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleTrips.map((trip) => (
                        <TableRow key={trip.id}>
                          <TableCell className="text-xs">
                            <div className="font-mono font-medium">{trip.id}</div>
                            <div className="text-[11px] text-muted-foreground">{trip.date}</div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div>{trip.route}</div>
                            <div className="text-[11px] text-muted-foreground">{trip.distance}</div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {trip.fare}
                          </TableCell>
                          <TableCell className="text-right">
                            <StatusBadge status={trip.status} tone={trip.status} />
                          </TableCell>
                        </TableRow>
                      ))}
                      {!tripsLoading && visibleTrips.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center text-xs text-muted-foreground">
                            No trips found for this driver yet.
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </TableBody>
                  </Table>
                </section>

                <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <ShieldCheck className="h-3.5 w-3.5" /> Automated Verification (Cashfree Secure ID)
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      Ops Admin retains final KYC approval
                    </span>
                  </div>
                  {verificationChecks.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No automated Secure ID checks recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {verificationChecks.map((chk) => (
                        <div
                          key={chk.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-2.5"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold uppercase">
                                {chk.service_type.replace(/_/g, ' ')}
                              </span>
                              <StatusBadge status={chk.status} tone={chk.status} />
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {chk.provider_reference ? `Ref: ${chk.provider_reference} • ` : ''}
                              Attempts: {chk.attempt_count}
                              {chk.verified_at ? ` • Verified: ${new Date(chk.verified_at).toLocaleDateString('en-IN')}` : ''}
                              {chk.document_expiry ? ` • Expiry: ${chk.document_expiry}` : ''}
                              {chk.name_match_score ? ` • Name match: ${chk.name_match_score}%` : ''}
                            </div>
                            {chk.mismatch_reason ? (
                              <p className="text-[11px] font-medium text-amber-600">{chk.mismatch_reason}</p>
                            ) : null}
                            {chk.error_code ? (
                              <p className="text-[11px] font-medium text-destructive">Code: {chk.error_code}</p>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={checkBusy !== null}
                              onClick={() =>
                                void handleSecureIdAction(
                                  { action: 'retry', service_type: chk.service_type },
                                  `retry-${chk.id}`,
                                )
                              }
                            >
                              {checkBusy === `retry-${chk.id}` ? 'Retrying…' : 'Retry'}
                            </Button>
                            {chk.status !== 'verified' ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={checkBusy !== null}
                                onClick={() =>
                                  void handleSecureIdAction(
                                    {
                                      action: 'manual_review',
                                      check_id: chk.id,
                                      status: 'verified',
                                      note: 'Verified manually by Ops Admin',
                                    },
                                    `manual-${chk.id}`,
                                  )
                                }
                              >
                                {checkBusy === `manual-${chk.id}` ? 'Saving…' : 'Mark Verified'}
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </TabsContent>

              <TabsContent value="activity" className="space-y-4">
                <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[
                    { label: 'Completion', value: `${driver.completionRate}%` },
                    { label: 'Acceptance', value: `${driver.acceptanceRate}%` },
                    { label: 'Cancellation', value: `${driver.cancellationRate}%` },
                    { label: 'Avg trip', value: driver.avgTripValue },
                    { label: 'Total earnings', value: driver.totalEarnings },
                    {
                      label: 'Rating',
                      value:
                        driver.rating > 0
                          ? `${driver.rating.toFixed(2)} ★${driver.ratingCount ? ` (${driver.ratingCount})` : ''}`
                          : 'Not rated yet',
                    },
                  ].map((m) => (
                    <div key={m.label} className="rounded-xl border border-border bg-card p-3">
                      <p className="text-[11px] text-muted-foreground">{m.label}</p>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
                        {m.value}
                      </p>
                    </div>
                  ))}
                </section>

                <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Activity className="h-3.5 w-3.5" /> Recent Activity
                  </h3>
                  <ul className="space-y-2.5">
                    {driver.recentActivity.map((item) => (
                      <li key={`${item.text}-${item.time}`} className="flex items-start gap-2.5 text-xs">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        <div>
                          <p className="font-medium text-foreground">{item.text}</p>
                          <p className="text-[11px] text-muted-foreground">{item.time}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              </TabsContent>
            </Tabs>
          </div>
        </SheetContent>
      </Sheet>

      <DocumentPreviewModal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc ? `${previewDoc.type} — ${driver.name}` : 'Document Preview'}
        subtitle={displayId}
        fileUrl={previewDoc?.fileUrl}
        status={previewDoc?.status}
        metadata={[
          { label: 'Document Type', value: previewDoc?.type ?? '—' },
          { label: 'Number / Key', value: previewDoc?.number ?? '—' },
          { label: 'Status', value: previewDoc?.status ?? '—' },
        ]}
      />
    </>
  )
}
