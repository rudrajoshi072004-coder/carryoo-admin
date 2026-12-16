import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  Ticket,
  UserPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  assignSupportTicket,
  fetchSupportMeta,
  fetchSupportTicketDetail,
  listSupportTickets,
  markSupportTicketRead,
  replySupportTicket,
  transitionSupportTicketStatus,
  updateSupportTicketPriority,
  type SupportMetaResponse,
  type SupportTicketDetailResponse,
  type SupportTicketRecord,
  type SupportTicketsPageResponse,
} from '@/api/services/support'
import { ConfirmDialog, SidePanel } from '@/components/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { TableToolbar } from '@/components/shared/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAdminLanguage } from '@/i18n/LanguageContext'

const PAGE_SIZE = 10

function formatIst(iso: string | null | undefined): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export default function Support() {
  const { t } = useAdminLanguage()
  const [meta, setMeta] = useState<SupportMetaResponse | null>(null)
  const [ticketsPage, setTicketsPage] = useState<SupportTicketsPageResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [queue, setQueue] = useState<'all' | 'mine' | 'unassigned'>('all')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [datePreset, setDatePreset] = useState('all')
  const [page, setPage] = useState(1)
  const epochRef = useRef(0)

  // Detail Drawer
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detail, setDetail] = useState<SupportTicketDetailResponse | null>(null)
  const [replyBody, setReplyBody] = useState('')
  const [isInternalNote, setIsInternalNote] = useState(false)
  const [submittingReply, setSubmittingReply] = useState(false)
  const [mutating, setMutating] = useState(false)
  const [resolveOpen, setResolveOpen] = useState(false)

  const loadQueue = useCallback(async () => {
    const epoch = ++epochRef.current
    setLoading(true)
    setError(null)
    try {
      const [metaRes, listRes] = await Promise.all([
        meta ? Promise.resolve(meta) : fetchSupportMeta(),
        listSupportTickets({
          page,
          page_size: PAGE_SIZE,
          queue,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          priority: priorityFilter !== 'all' ? priorityFilter : undefined,
          category: categoryFilter !== 'all' ? categoryFilter : undefined,
          date_preset: datePreset !== 'all' ? datePreset : undefined,
          search: search.trim() || undefined,
        }),
      ])
      if (epoch === epochRef.current) {
        if (!meta) setMeta(metaRes)
        setTicketsPage(listRes)
      }
    } catch (err: unknown) {
      if (epoch !== epochRef.current) return
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Failed to load support tickets.'
      setError(msg)
    } finally {
      if (epoch === epochRef.current) {
        setLoading(false)
      }
    }
  }, [meta, page, queue, statusFilter, priorityFilter, categoryFilter, datePreset, search])

  useEffect(() => {
    void loadQueue()
  }, [loadQueue])

  const openTicket = useCallback(
    async (ticket: SupportTicketRecord) => {
      setDetailOpen(true)
      setDetailLoading(true)
      setReplyBody('')
      setIsInternalNote(false)
      try {
        const res = await fetchSupportTicketDetail(ticket.id)
        setDetail(res)
        if (ticket.unread_count > 0) {
          await markSupportTicketRead(ticket.id)
          void loadQueue()
        }
      } catch (err: unknown) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Could not load ticket conversation.'
        toast.error('Load failed', { description: msg })
      } finally {
        setDetailLoading(false)
      }
    },
    [loadQueue],
  )

  const refreshDetail = async (ticketId: string) => {
    const res = await fetchSupportTicketDetail(ticketId)
    setDetail(res)
    await loadQueue()
  }

  const handleReply = async () => {
    if (!detail || !replyBody.trim() || submittingReply) return
    setSubmittingReply(true)
    const idemKey =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `sup-${Date.now()}`
    try {
      await replySupportTicket(
        detail.ticket.id,
        { body: replyBody.trim(), is_internal: isInternalNote },
        idemKey,
      )
      setReplyBody('')
      toast.success(isInternalNote ? 'Internal note saved' : 'Reply sent')
      await refreshDetail(detail.ticket.id)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Failed to send reply.'
      toast.error('Reply failed', { description: msg })
    } finally {
      setSubmittingReply(false)
    }
  }

  const handleAssign = async (agentId: string) => {
    if (!detail || mutating) return
    setMutating(true)
    try {
      await assignSupportTicket(detail.ticket.id, agentId === 'unassigned' ? null : agentId)
      toast.success('Assignment updated')
      await refreshDetail(detail.ticket.id)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Assignment failed.'
      toast.error('Assignment failed', { description: msg })
    } finally {
      setMutating(false)
    }
  }

  const handlePriorityChange = async (priority: string) => {
    if (!detail || mutating) return
    setMutating(true)
    try {
      await updateSupportTicketPriority(detail.ticket.id, priority)
      toast.success('Priority updated')
      await refreshDetail(detail.ticket.id)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Priority update failed.'
      toast.error('Update failed', { description: msg })
    } finally {
      setMutating(false)
    }
  }

  const handleTransitionStatus = async (newStatus: string, notes = '') => {
    if (!detail || mutating) return
    setMutating(true)
    try {
      await transitionSupportTicketStatus(detail.ticket.id, newStatus, notes)
      toast.success(`Ticket marked ${newStatus.replace(/_/g, ' ')}`)
      setResolveOpen(false)
      await refreshDetail(detail.ticket.id)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Status update failed.'
      toast.error('Transition failed', { description: msg })
    } finally {
      setMutating(false)
    }
  }

  const columns: DataTableColumn<SupportTicketRecord>[] = useMemo(
    () => [
      {
        key: 'ticket',
        header: 'Ticket',
        render: (r) => (
          <div className="max-w-[260px]">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] text-muted-foreground">{r.ticket_code}</span>
              {r.unread_count > 0 ? <Badge variant="default">{r.unread_count} new</Badge> : null}
            </div>
            <p className="truncate text-xs font-medium text-foreground">{r.subject}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {r.requester_name} ({r.requester_role})
            </p>
          </div>
        ),
      },
      {
        key: 'category',
        header: 'Category',
        render: (r) => <Badge variant="outline">{r.category}</Badge>,
      },
      {
        key: 'priority',
        header: 'Priority',
        render: (r) => (
          <Badge
            variant={r.priority === 'urgent' || r.priority === 'high' ? 'warning' : 'outline'}
          >
            {r.priority}
          </Badge>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (r) => (
          <StatusBadge
            status={r.status}
            tone={
              r.status === 'resolved' || r.status === 'closed'
                ? 'completed'
                : r.status === 'waiting_for_requester'
                  ? 'warning'
                  : 'info'
            }
          />
        ),
      },
      {
        key: 'assigned',
        header: 'Assigned Agent',
        render: (r) => (
          <span className="text-xs text-foreground">
            {r.assigned_to_name ?? <span className="text-muted-foreground">Unassigned</span>}
          </span>
        ),
      },
      {
        key: 'updated',
        header: 'Last Activity (IST)',
        render: (r) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatIst(r.last_message_at || r.created_at)}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (r) => (
          <Button variant="outline" size="sm" onClick={() => void openTicket(r)}>
            <MessageSquare className="h-3.5 w-3.5" />
            Open
          </Button>
        ),
      },
    ],
    [openTicket],
  )

  const summary = ticketsPage?.summary
  const canEdit = meta?.can_edit ?? false

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.support.title')}
        subtitle={t('pages.support.subtitle')}
        crumbs={[{ label: 'Operations' }, { label: 'Support' }]}
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadQueue()} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {/* Real Database Summary KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="pt-4 text-xs">
            <p className="text-muted-foreground">Total Tickets</p>
            <p className="mt-1 font-mono text-lg font-semibold">{summary?.total ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 text-xs">
            <p className="text-muted-foreground">Open / Reopened</p>
            <p className="mt-1 font-mono text-lg font-semibold">{summary?.open_count ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 text-xs">
            <p className="text-muted-foreground">In Progress / Waiting</p>
            <p className="mt-1 font-mono text-lg font-semibold">
              {(summary?.in_progress ?? 0) + (summary?.waiting ?? 0)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 text-xs">
            <p className="text-muted-foreground">Unassigned</p>
            <p className="mt-1 font-mono text-lg font-semibold">{summary?.unassigned ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 text-xs">
            <p className="text-muted-foreground">Resolved / Closed</p>
            <p className="mt-1 font-mono text-lg font-semibold">{summary?.resolved ?? 0}</p>
          </CardContent>
        </Card>
      </div>

      {/* Queue Tabs & Filters */}
      <Tabs
        value={queue}
        onValueChange={(v) => {
          setQueue(v as 'all' | 'mine' | 'unassigned')
          setPage(1)
        }}
      >
        <TabsList>
          <TabsTrigger value="all">
            <Ticket className="mr-1.5 h-3.5 w-3.5" />
            All ({summary?.total ?? 0})
          </TabsTrigger>
          <TabsTrigger value="mine">
            <UserPlus className="mr-1.5 h-3.5 w-3.5" />
            My Assigned ({summary?.mine ?? 0})
          </TabsTrigger>
          <TabsTrigger value="unassigned">
            <Clock className="mr-1.5 h-3.5 w-3.5" />
            Unassigned ({summary?.unassigned ?? 0})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <TableToolbar>
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v)
            setPage(1)
          }}
          placeholder="Search ticket code, subject, phone…"
          ariaLabel="Search support tickets"
        />
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[165px]" aria-label="Filter by status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {(meta?.statuses ?? []).map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={priorityFilter}
          onValueChange={(v) => {
            setPriorityFilter(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[140px]" aria-label="Filter by priority">
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Priorities</SelectItem>
            {(meta?.priorities ?? []).map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={categoryFilter}
          onValueChange={(v) => {
            setCategoryFilter(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[175px]" aria-label="Filter by category">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {(meta?.categories ?? []).map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={datePreset}
          onValueChange={(v) => {
            setDatePreset(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[140px]" aria-label="Filter by date">
            <SelectValue placeholder="Date" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Dates</SelectItem>
            <SelectItem value="today">Today (IST)</SelectItem>
            <SelectItem value="last_7_days">Last 7 Days</SelectItem>
            <SelectItem value="last_30_days">Last 30 Days</SelectItem>
          </SelectContent>
        </Select>
      </TableToolbar>

      <DataTable
        columns={columns}
        data={ticketsPage?.results ?? []}
        getRowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={() => void loadQueue()}
        emptyTitle="No support tickets found"
        emptyDescription="Tickets created by customers, drivers, and fleet owners appear here."
        pagination={{
          page,
          totalPages: Math.max(1, Math.ceil((ticketsPage?.count ?? 0) / PAGE_SIZE)),
          total: ticketsPage?.count ?? 0,
          pageSize: PAGE_SIZE,
          onPageChange: setPage,
        }}
      />

      {/* Ticket Detail & Conversation Drawer */}
      <SidePanel
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detail ? `${detail.ticket.ticket_code} — ${detail.ticket.subject}` : 'Ticket Details'}
        width={600}
      >
        {detailLoading && !detail ? (
          <p className="text-xs text-muted-foreground">Loading ticket conversation…</p>
        ) : detail ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-border p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  {detail.ticket.requester_name} ({detail.ticket.requester_phone}) ·{' '}
                  {detail.ticket.requester_role}
                </span>
                <StatusBadge status={detail.ticket.status} />
              </div>
              <p className="text-muted-foreground">{detail.ticket.description}</p>
              {detail.ticket.booking_ref ? (
                <p className="font-mono text-[11px] text-primary">
                  Booking: {detail.ticket.booking_ref}
                </p>
              ) : null}
            </div>

            {canEdit ? (
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-muted-foreground">Assigned Agent</label>
                  <Select
                    value={detail.ticket.assigned_to_id ?? 'unassigned'}
                    onValueChange={(v) => void handleAssign(v)}
                    disabled={mutating}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">Unassigned</SelectItem>
                      {(meta?.agents ?? []).map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name} ({a.role})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-muted-foreground">Priority</label>
                  <Select
                    value={detail.ticket.priority}
                    onValueChange={(v) => void handlePriorityChange(v)}
                    disabled={mutating}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(meta?.priorities ?? []).map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-end gap-1.5">
                  {detail.ticket.status !== 'resolved' && detail.ticket.status !== 'closed' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      disabled={mutating}
                      onClick={() => setResolveOpen(true)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Resolve
                    </Button>
                  ) : detail.ticket.status === 'resolved' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      disabled={mutating}
                      onClick={() =>
                        void handleTransitionStatus('closed', detail.ticket.resolution_notes)
                      }
                    >
                      Close Ticket
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Persistent Conversation Thread */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">Conversation History</p>
              <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-border p-3">
                {detail.messages.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No replies yet.</p>
                ) : (
                  detail.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-md border px-3 py-2 text-xs ${
                        m.is_internal
                          ? 'border-amber-300 bg-amber-50/70 dark:bg-amber-950/30'
                          : 'border-border bg-card'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {m.sender_name} ({m.sender_role})
                        </span>
                        <div className="flex items-center gap-1.5">
                          {m.is_internal ? (
                            <Badge variant="warning" className="gap-1">
                              <Lock className="h-2.5 w-2.5" />
                              Internal Note
                            </Badge>
                          ) : null}
                          <span className="text-[10px] text-muted-foreground">
                            {formatIst(m.created_at)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-foreground">{m.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Reply / Internal Note Composer */}
            {canEdit ? (
              <div className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground">
                    {isInternalNote ? 'Private Internal Note (Admins Only)' : 'Public Reply'}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={isInternalNote ? 'default' : 'outline'}
                    onClick={() => setIsInternalNote((v) => !v)}
                  >
                    <Lock className="h-3 w-3" />
                    {isInternalNote ? 'Internal Note' : 'Make Internal'}
                  </Button>
                </div>
                <textarea
                  rows={3}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder={
                    isInternalNote
                      ? 'Add a private note visible only to support staff…'
                      : 'Write a reply to the requester…'
                  }
                />
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={() => void handleReply()}
                    disabled={submittingReply || !replyBody.trim()}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {submittingReply ? 'Sending…' : isInternalNote ? 'Save Note' : 'Send Reply'}
                  </Button>
                </div>
              </div>
            ) : null}

            {/* Activity Timeline */}
            {detail.activities.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-foreground">Activity Timeline</p>
                <div className="max-h-36 space-y-1 overflow-y-auto text-[11px] text-muted-foreground">
                  {detail.activities.map((a) => (
                    <div key={a.id} className="flex items-center justify-between border-b border-border/50 py-1">
                      <span>
                        <strong className="text-foreground">{a.actor_label}</strong> · {a.action}
                        {a.new_value ? ` → ${a.new_value}` : ''}
                      </span>
                      <span>{formatIst(a.created_at)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </SidePanel>

      {/* Resolve Ticket Dialog */}
      <ConfirmDialog
        open={resolveOpen}
        onClose={() => setResolveOpen(false)}
        title="Resolve Support Ticket"
        description="Enter resolution notes (required) before marking this ticket resolved."
        confirmLabel="Mark Resolved"
        withReason
        reasonLabel="Resolution Notes"
        reasonPlaceholder="Summarize how this issue was resolved…"
        loading={mutating}
        onConfirm={(reason) => void handleTransitionStatus('resolved', reason ?? '')}
      />
    </div>
  )
}
