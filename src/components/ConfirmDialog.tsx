import { useEffect, useState, type ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
  withReason?: boolean
  reasonRequired?: boolean
  minReasonLength?: number
  reasonLabel?: string
  reasonPlaceholder?: string
  loading?: boolean
  onConfirm: (reason?: string) => void | Promise<void>
  onClose: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  withReason = false,
  reasonRequired = true,
  minReasonLength = 1,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Enter a reason…',
  loading = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) {
      setReason('')
      setSubmitting(false)
    }
  }, [open])

  const isBusy = loading || submitting
  const trimmedReasonLen = reason.trim().length
  const canConfirm = (!withReason || !reasonRequired || trimmedReasonLen >= minReasonLength) && !isBusy

  const handleConfirm = async () => {
    if (!canConfirm) return
    setSubmitting(true)
    try {
      await onConfirm(withReason ? reason.trim() : undefined)
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => (!next && !isBusy ? onClose() : undefined)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        {withReason ? (
          <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
            <span>{reasonLabel}</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              rows={3}
              aria-required
              disabled={isBusy}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            />
            {reasonRequired && trimmedReasonLen > 0 && trimmedReasonLen < minReasonLength ? (
              <span className="text-[11px] text-destructive">
                Enter at least {minReasonLength} characters.
              </span>
            ) : null}
          </label>
        ) : null}

        <AlertDialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isBusy}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'destructive' : 'default'}
            disabled={!canConfirm}
            onClick={() => void handleConfirm()}
          >
            {isBusy ? 'Processing…' : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function SidePanel({
  open,
  title,
  onClose,
  width = 480,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  width?: number
  children: ReactNode
}) {
  return (
    <Sheet open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <SheetContent
        side="right"
        className="w-full p-0"
        style={{ maxWidth: `${width}px` }}
      >
        <header className="border-b border-border bg-card px-5 py-4 pr-12">
          <SheetTitle className="truncate text-base">{title}</SheetTitle>
          <SheetDescription className="sr-only">{title}</SheetDescription>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
