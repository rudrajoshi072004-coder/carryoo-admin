import { Badge, type BadgeProps } from '@/components/ui/badge'

const TONE_VARIANT_MAP: Record<string, BadgeProps['variant']> = {
  completed: 'success',
  active: 'success',
  verified: 'success',
  approved: 'success',
  paid: 'success',
  success: 'success',
  in_transit: 'info',
  picked_up: 'info',
  driver_arriving: 'info',
  assigned: 'info',
  searching: 'warning',
  pending: 'warning',
  payment_pending: 'warning',
  warning: 'warning',
  cancelled: 'destructive',
  cancelled_by_customer: 'destructive',
  cancelled_by_driver: 'destructive',
  cancelled_by_admin: 'destructive',
  failed: 'destructive',
  no_driver_found: 'destructive',
  rejected: 'destructive',
  inactive: 'secondary',
  off: 'secondary',
}

export function StatusBadge({
  status,
  tone,
  className,
}: {
  status: string
  tone?: string
  className?: string
}) {
  const key = (tone ?? status).toLowerCase().replace(/[\s-]+/g, '_')
  const variant = TONE_VARIANT_MAP[key] ?? 'outline'
  return (
    <Badge variant={variant} className={className}>
      {status}
    </Badge>
  )
}
