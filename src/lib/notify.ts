import { toast } from 'sonner'

export type NotifyTone = 'success' | 'error' | 'warning' | 'info'

export function notify({
  title,
  description,
  tone = 'success',
}: {
  title: string
  description?: string
  tone?: NotifyTone
}) {
  const opts = description ? { description } : undefined
  switch (tone) {
    case 'error':
      return toast.error(title, opts)
    case 'warning':
      return toast.warning(title, opts)
    case 'info':
      return toast.info(title, opts)
    default:
      return toast.success(title, opts)
  }
}
