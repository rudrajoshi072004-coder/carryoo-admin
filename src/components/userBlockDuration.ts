export function formatRemainingDuration(expiresAt: string | null | undefined): string {
  if (!expiresAt) return '—'
  const target = new Date(expiresAt).getTime()
  if (Number.isNaN(target)) return '—'
  const diffSec = Math.max(0, Math.floor((target - Date.now()) / 1000))
  if (diffSec === 0) return 'Expired'
  const hours = Math.floor(diffSec / 3600)
  const mins = Math.floor((diffSec % 3600) / 60)
  if (hours >= 24) {
    const days = Math.floor(hours / 24)
    const remHours = hours % 24
    return `${days}d ${remHours}h ${mins}m remaining`
  }
  return `${hours}h ${mins}m remaining`
}
