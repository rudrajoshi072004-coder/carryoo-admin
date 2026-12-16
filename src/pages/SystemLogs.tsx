import { useMemo, useState } from 'react'
import { Download, Eye } from 'lucide-react'
import { toast } from 'sonner'
import { SidePanel } from '@/components/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAdminLanguage } from '@/i18n/LanguageContext'
import { useAsyncData } from '@/hooks/useAsyncData'
import { exportCsv, paginate } from '@/lib/utils'
import { fetchSystemLogsAdmin } from '@/api/services/adminData'
import {
  logCategories,
  logSeverities,
  type LogCategory,
  type SystemLog,
} from '@/data/systemLogsData'

const PAGE_SIZE = 10

async function fetchLogs() {
  return fetchSystemLogsAdmin()
}

export default function SystemLogs() {
  const { t } = useAdminLanguage()
  const { data: logs, loading, error, refetch } = useAsyncData(fetchLogs, [])

  const [activeTab, setActiveTab] = useState<LogCategory>('login')
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState<string>(logSeverities[0])
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<SystemLog | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)

  const tabCounts = useMemo(() => {
    if (!logs) return {} as Record<LogCategory, number>
    return logCategories.reduce(
      (acc, cat) => {
        acc[cat.id] = logs.filter((l) => l.category === cat.id).length
        return acc
      },
      {} as Record<LogCategory, number>,
    )
  }, [logs])

  const filtered = useMemo(() => {
    if (!logs) return []
    const q = search.trim().toLowerCase()
    return logs.filter((log) => {
      const matchesTab = log.category === activeTab
      const matchesSearch =
        !q ||
        log.id.toLowerCase().includes(q) ||
        log.user.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.ip.includes(q)
      const matchesSeverity = severityFilter === 'All Severity' || log.severity === severityFilter
      return matchesTab && matchesSearch && matchesSeverity
    })
  }, [logs, activeTab, search, severityFilter])

  const paged = useMemo(() => paginate(filtered, page, PAGE_SIZE), [filtered, page])

  const openDetail = (log: SystemLog) => {
    setSelected(log)
    setPanelOpen(true)
  }

  const handleExport = () => {
    if (!filtered.length) {
      toast.warning('Nothing to export', { description: 'No logs match current filters.' })
      return
    }
    exportCsv(
      `carryoo-logs-${activeTab}-${Date.now()}.csv`,
      ['ID', 'Timestamp', 'Severity', 'User', 'Action', 'Resource', 'IP', 'City', 'Details'],
      filtered.map((l) => [l.id, l.timestamp, l.severity, l.user, l.action, l.resource, l.ip, l.city, l.details]),
    )
    toast.success('Export complete', { description: `${filtered.length} log entries exported as CSV.` })
  }

  const columns: DataTableColumn<SystemLog>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'ID',
        render: (log) => (
          <span className="font-mono text-xs font-medium text-foreground whitespace-nowrap">
            {log.id}
          </span>
        ),
      },
      {
        key: 'timestamp',
        header: 'Timestamp',
        render: (log) => (
          <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
            {log.timestamp}
          </span>
        ),
      },
      {
        key: 'severity',
        header: 'Severity',
        render: (log) => (
          <StatusBadge
            status={log.severity}
            tone={log.severity === 'Error' ? 'failed' : log.severity === 'Warning' ? 'warning' : 'info'}
          />
        ),
      },
      {
        key: 'user',
        header: 'User',
        render: (log) => <span className="text-xs font-medium text-foreground">{log.user}</span>,
      },
      {
        key: 'action',
        header: 'Action',
        render: (log) => <span className="text-xs text-foreground">{log.action}</span>,
      },
      {
        key: 'resource',
        header: 'Resource',
        render: (log) => (
          <span className="font-mono text-xs text-muted-foreground">{log.resource}</span>
        ),
      },
      {
        key: 'ip',
        header: 'IP / City',
        render: (log) => (
          <div className="text-xs whitespace-nowrap">
            <span className="font-mono">{log.ip}</span>
            {log.city ? <span className="ml-1.5 text-muted-foreground">({log.city})</span> : null}
          </div>
        ),
      },
      {
        key: 'inspect',
        header: '',
        align: 'right',
        render: (log) => (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            aria-label={`Inspect log ${log.id}`}
            onClick={(e) => {
              e.stopPropagation()
              openDetail(log)
            }}
          >
            <Eye className="h-4 w-4" />
          </Button>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('pages.systemLogs.title')}
        subtitle={t('pages.systemLogs.subtitle')}
        crumbs={[{ label: 'Dashboard', to: '/' }, { label: 'System Logs' }]}
        actions={
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => {
          setActiveTab(v as LogCategory)
          setPage(1)
        }}
      >
        <TabsList className="w-full justify-start overflow-x-auto">
          {logCategories.map((cat) => (
            <TabsTrigger key={cat.id} value={cat.id} className="gap-1.5">
              <span>{cat.label}</span>
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                {tabCounts[cat.id] ?? 0}
              </Badge>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <TableToolbar>
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v)
            setPage(1)
          }}
          placeholder="Search log ID, user, action, IP…"
          ariaLabel="Search system logs"
        />
        <Select
          value={severityFilter}
          onValueChange={(v) => {
            setSeverityFilter(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[155px]" aria-label="Filter by severity">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {logSeverities.map((sev) => (
              <SelectItem key={sev} value={sev}>
                {sev}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableToolbar>

      <DataTable
        data={paged.items}
        columns={columns}
        getRowKey={(l) => l.id}
        loading={loading}
        error={error}
        onRetry={refetch}
        onRowClick={openDetail}
        emptyTitle="No log entries"
        emptyDescription="No logs match the selected category or filters."
        pagination={{
          page: paged.page,
          totalPages: paged.totalPages,
          total: paged.total,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
      />

      <SidePanel
        open={panelOpen}
        title={selected ? `Log ${selected.id}` : 'Log details'}
        onClose={() => setPanelOpen(false)}
      >
        {selected ? (
          <div className="space-y-4">
            <dl className="divide-y divide-border rounded-xl border border-border bg-card text-xs">
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted-foreground">Timestamp</dt>
                <dd className="font-mono text-foreground">{selected.timestamp}</dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted-foreground">Severity</dt>
                <dd>
                  <StatusBadge
                    status={selected.severity}
                    tone={selected.severity === 'Error' ? 'failed' : selected.severity === 'Warning' ? 'warning' : 'info'}
                  />
                </dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted-foreground">User</dt>
                <dd className="font-medium text-foreground">{selected.user}</dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted-foreground">Action</dt>
                <dd className="text-foreground">{selected.action}</dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted-foreground">Resource</dt>
                <dd className="font-mono text-foreground">{selected.resource}</dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted-foreground">IP / City</dt>
                <dd className="font-mono text-foreground">
                  {selected.ip} {selected.city ? `(${selected.city})` : ''}
                </dd>
              </div>
            </dl>
            <div className="rounded-xl border border-border bg-muted/40 p-3.5 text-xs">
              <p className="font-semibold text-muted-foreground">Details</p>
              <p className="mt-1 whitespace-pre-wrap text-foreground">{selected.details}</p>
            </div>
          </div>
        ) : null}
      </SidePanel>
    </div>
  )
}
