import { Area, AreaChart, ResponsiveContainer } from 'recharts'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface StatCardProps {
  title: string
  value: string
  growth?: number
  icon: LucideIcon
  sparkline?: number[]
  accent?: string
  href?: string
  live?: boolean
}

export function StatCard({
  title,
  value,
  growth,
  icon: Icon,
  sparkline,
  accent = '#2563eb',
  href,
  live,
}: StatCardProps) {
  const hasGrowth = typeof growth === 'number' && Number.isFinite(growth)
  const isPositive = (growth ?? 0) >= 0
  const chartData = (sparkline ?? []).map((v, i) => ({ i, v }))
  const gradientId = `stat-${title.replace(/[^a-zA-Z0-9]/g, '')}`

  const inner = (
    <Card
      className={cn(
        'h-full transition-all duration-150',
        href
          ? 'hover:border-primary/40 hover:shadow-[var(--cy-shadow-md)]'
          : 'hover:border-border/90',
      )}
    >
      <CardContent className="flex flex-col gap-3 p-4 pt-4">
        <div className="flex items-center justify-between gap-2">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${accent}14`, color: accent }}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </div>
          {live ? (
            <Badge variant="info" className="gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-pulse" />
              Live
            </Badge>
          ) : hasGrowth ? (
            <Badge variant={isPositive ? 'success' : 'destructive'}>
              {isPositive ? '+' : ''}
              {(growth ?? 0).toFixed(1)}%
            </Badge>
          ) : null}
        </div>

        <div className="space-y-0.5">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>
          <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
            {value}
          </p>
        </div>

        {chartData.length > 0 ? (
          <div className="h-10 w-full" aria-hidden>
            <ResponsiveContainer width="100%" height={40}>
              <AreaChart data={chartData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={accent} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={accent} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="v"
                  stroke={accent}
                  strokeWidth={1.75}
                  fill={`url(#${gradientId})`}
                  animationDuration={750}
                  animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )

  if (href) {
    return (
      <Link to={href} className="block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-2xl">
        {inner}
      </Link>
    )
  }

  return inner
}
