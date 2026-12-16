import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        outline: 'border-border bg-card text-foreground',
        success: 'border-emerald-200 bg-[var(--status-success-bg)] text-emerald-700 dark:border-emerald-800/60 dark:text-emerald-300',
        warning: 'border-amber-200 bg-[var(--status-warning-bg)] text-amber-700 dark:border-amber-800/60 dark:text-amber-300',
        destructive: 'border-red-200 bg-[var(--status-danger-bg)] text-red-700 dark:border-red-800/60 dark:text-red-300',
        info: 'border-sky-200 bg-[var(--status-info-bg)] text-sky-700 dark:border-sky-800/60 dark:text-sky-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge }
