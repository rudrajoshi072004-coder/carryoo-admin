import { useState, useEffect } from 'react'
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from 'lucide-react'
import { api, API_BASE_URL } from '@/api/client'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'

export interface DocumentPreviewModalProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  fileUrl?: string | null
  fileType?: 'image' | 'pdf' | 'unknown'
  status?: string
  metadata?: Array<{ label: string; value: string }>
  onApprove?: () => void
  onReject?: () => void
  approving?: boolean
  rejecting?: boolean
}

export default function DocumentPreviewModal({
  open,
  onClose,
  title,
  subtitle,
  fileUrl,
  fileType = 'image',
  status,
  metadata = [],
  onApprove,
  onReject,
  approving = false,
  rejecting = false,
}: DocumentPreviewModalProps) {
  const [zoom, setZoom] = useState(100)
  const [rotation, setRotation] = useState(0)
  const [hasError, setHasError] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [reloadNonce, setReloadNonce] = useState(0)

  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [detectedMimeType, setDetectedMimeType] = useState<string>('')
  const isLocalFileUri = Boolean(fileUrl && fileUrl.startsWith('file://'))
  const validWebUrl = Boolean(fileUrl && !isLocalFileUri)
  const isBackendProxyUrl = Boolean(
    fileUrl &&
      (fileUrl.startsWith('/api/') || fileUrl.startsWith('/admin/') || fileUrl.startsWith(API_BASE_URL)),
  )

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null

    if (!open) {
      setBlobUrl(null)
      setDetectedMimeType('')
      setHasError(false)
      setIsLoading(false)
      return () => {}
    }

    setZoom(100)
    setRotation(0)
    setHasError(false)
    setDetectedMimeType('')

    if (!validWebUrl || !fileUrl) {
      setBlobUrl(null)
      setIsLoading(false)
      return () => {}
    }

    if (!isBackendProxyUrl) {
      setBlobUrl(null)
      setIsLoading(true)
      return () => {}
    }

    setBlobUrl(null)
    setIsLoading(true)

    const requestUrl = fileUrl.startsWith('/api/v1/') ? fileUrl.slice('/api/v1'.length) : fileUrl
    api
      .get(requestUrl, { responseType: 'blob' })
      .then((res: { data: Blob }) => {
        const blob = res.data
        if (!blob || blob.size === 0) {
          throw new Error('Empty document response')
        }
        const mime = (blob.type || '').toLowerCase()
        const isSupported =
          mime.startsWith('image/') ||
          mime === 'application/pdf' ||
          mime === 'application/octet-stream' ||
          mime === ''
        if (!isSupported) {
          throw new Error(`Unsupported document MIME type: ${mime}`)
        }

        objectUrl = URL.createObjectURL(blob)
        if (!cancelled) {
          setDetectedMimeType(mime)
          setBlobUrl(objectUrl)
          setHasError(false)
          if (mime === 'application/pdf') {
            setIsLoading(false)
          }
        } else {
          URL.revokeObjectURL(objectUrl)
          objectUrl = null
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBlobUrl(null)
          setHasError(true)
          setIsLoading(false)
        }
      })

    return () => {
      cancelled = true
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
        objectUrl = null
      }
    }
  }, [open, fileUrl, validWebUrl, isBackendProxyUrl, reloadNonce])

  const handleZoomIn = () => setZoom((z) => Math.min(z + 25, 300))
  const handleZoomOut = () => setZoom((z) => Math.max(z - 25, 50))
  const handleResetView = () => {
    setZoom(100)
    setRotation(0)
  }
  const handleRotate = () => setRotation((r) => (r + 90) % 360)

  const isPdf =
    fileType === 'pdf' ||
    detectedMimeType.toLowerCase().includes('pdf') ||
    (fileUrl ? fileUrl.toLowerCase().endsWith('.pdf') : false)

  const mediaSrc = isBackendProxyUrl ? blobUrl : fileUrl || null
  const hasSidebar = metadata.length > 0 || Boolean(onApprove) || Boolean(onReject)

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent className="max-w-5xl gap-0 overflow-hidden p-0">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-5 py-3.5 pr-12">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle className="truncate text-base">{title}</DialogTitle>
              {status ? <StatusBadge status={status} tone={status.toLowerCase()} /> : null}
            </div>
            {subtitle ? (
              <DialogDescription className="truncate">{subtitle}</DialogDescription>
            ) : (
              <DialogDescription className="sr-only">Document preview modal</DialogDescription>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isPdf && fileUrl && !hasError ? (
              <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/60 p-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Zoom Out"
                  aria-label="Zoom Out"
                  onClick={handleZoomOut}
                  disabled={zoom <= 50}
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                <span className="min-w-[44px] text-center text-xs font-medium tabular-nums text-foreground">
                  {zoom}%
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Zoom In"
                  aria-label="Zoom In"
                  onClick={handleZoomIn}
                  disabled={zoom >= 300}
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Rotate 90° Clockwise"
                  aria-label="Rotate Clockwise"
                  onClick={handleRotate}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Reset Zoom & Rotation"
                  aria-label="Reset View"
                  onClick={handleResetView}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : null}

            {fileUrl && !hasError ? (
              <Button variant="outline" size="icon" className="h-8 w-8" asChild>
                <a
                  href={blobUrl || fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Open in new tab"
                  aria-label="Open original file in new tab"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            ) : null}
          </div>
        </header>

        {/* Body */}
        <div className="grid max-h-[80vh] grid-cols-1 lg:grid-cols-[1fr_280px]">
          <div className="relative flex min-h-[380px] items-center justify-center overflow-auto bg-slate-950/90 p-6">
            {isLocalFileUri ? (
              <div className="max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-primary">
                  <ImageIcon className="h-6 w-6" strokeWidth={1.5} />
                </div>
                <h3 className="text-sm font-semibold text-foreground">Mobile Device Capture</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  This document was captured on the driver&apos;s mobile device. Cloud synchronization will update this preview automatically once synced from the driver app.
                </p>
                <p className="mt-3 break-all rounded-lg border border-border bg-muted px-3 py-2 font-mono text-[11px] text-muted-foreground">
                  {fileUrl}
                </p>
              </div>
            ) : isPdf && validWebUrl && !hasError ? (
              mediaSrc ? (
                <iframe
                  src={mediaSrc}
                  title={title}
                  className="h-[68vh] w-full rounded-lg border border-border bg-white"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-xs text-slate-300">
                  <RefreshCw className="h-5 w-5 animate-spin" />
                  <span>Loading PDF document…</span>
                </div>
              )
            ) : validWebUrl && !hasError ? (
              <div className="flex items-center justify-center">
                {(isLoading || !mediaSrc) && (
                  <div className="flex flex-col items-center gap-2 text-xs text-slate-300">
                    <RefreshCw className="h-5 w-5 animate-spin" />
                    <span>Loading high-resolution document…</span>
                  </div>
                )}
                {mediaSrc ? (
                  <img
                    src={mediaSrc}
                    alt={title}
                    className="max-h-[68vh] max-w-full rounded-md object-contain shadow-md"
                    style={{
                      transform: `scale(${zoom / 100}) rotate(${rotation}deg)`,
                      transition: 'transform 0.15s ease-out',
                      display: isLoading ? 'none' : 'block',
                    }}
                    onLoad={(e) => {
                      if (e.currentTarget.naturalWidth > 0 && e.currentTarget.naturalHeight > 0) {
                        setIsLoading(false)
                      } else {
                        setIsLoading(false)
                        setHasError(true)
                      }
                    }}
                    onError={() => {
                      setIsLoading(false)
                      setHasError(true)
                    }}
                  />
                ) : null}
              </div>
            ) : (
              <div className="max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  {isPdf ? (
                    <FileText className="h-6 w-6" strokeWidth={1.5} />
                  ) : (
                    <ImageIcon className="h-6 w-6" strokeWidth={1.5} />
                  )}
                </div>
                <h3 className="text-sm font-semibold text-foreground">
                  {hasError ? 'Document Failed to Load' : 'Preview Pending Upload'}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {hasError
                    ? 'The authenticated document could not be loaded or timed out. Retry or verify storage permissions.'
                    : 'No file has been uploaded for this slot yet, or storage sync is in progress.'}
                </p>
                {hasError && validWebUrl ? (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setReloadNonce((n) => n + 1)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {hasSidebar ? (
            <aside className="flex flex-col justify-between gap-5 overflow-y-auto border-t border-border bg-card p-5 lg:border-l lg:border-t-0">
              {metadata.length > 0 ? (
                <div className="space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Document Information
                  </h4>
                  <dl className="space-y-2.5">
                    {metadata.map((item, idx) => (
                      <div key={idx} className="rounded-lg border border-border bg-muted/40 px-3 py-2">
                        <dt className="text-[11px] font-medium text-muted-foreground">{item.label}</dt>
                        <dd className="mt-0.5 break-all text-xs font-medium text-foreground">
                          {item.value || '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}

              {(onApprove || onReject) && (
                <div className="space-y-2.5 border-t border-border pt-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Verification Review
                  </h4>
                  <div className="flex flex-col gap-2">
                    {onApprove ? (
                      <Button
                        onClick={onApprove}
                        disabled={approving || rejecting}
                        className="w-full"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {approving ? 'Approving…' : 'Approve Document'}
                      </Button>
                    ) : null}
                    {onReject ? (
                      <Button
                        variant="outline"
                        onClick={onReject}
                        disabled={approving || rejecting}
                        className="w-full border-destructive/40 text-destructive hover:bg-[var(--status-danger-bg)] hover:text-destructive"
                      >
                        <XCircle className="h-4 w-4" />
                        {rejecting ? 'Rejecting…' : 'Reject Document'}
                      </Button>
                    ) : null}
                  </div>
                </div>
              )}
            </aside>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
