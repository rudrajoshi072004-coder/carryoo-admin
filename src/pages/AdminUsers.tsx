import { useCallback, useEffect, useState } from 'react'
import {
  Eye,
  MailCheck,
  RefreshCw,
  Shield,
  ShieldAlert,
  UserCog,
  UserPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/api/client'
import {
  fetchAdminUsersMeta,
  listEmployees,
  resendEmployeeInvite,
} from '@/api/services/adminUsers'
import type { AdminUsersMeta, EmployeeListItem } from '@/api/types'
import {
  EmployeeDetailSheet,
  type EmployeeDetailTab,
} from '@/components/admin-users/EmployeeDetailSheet'
import { InviteEmployeeDialog } from '@/components/admin-users/InviteEmployeeDialog'
import {
  formatAccountStatus,
  formatDateTime,
  formatInvitationStatus,
} from '@/components/admin-users/roleCatalog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { RowActionMenu, type RowActionItem } from '@/components/shared/RowActionMenu'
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
import { useAuth } from '@/context/AuthContext'

const PAGE_SIZE = 20

export default function AdminUsers() {
  const { user, hasPermission } = useAuth()
  const canView = hasPermission('admin_users.view')
  const canManage = hasPermission('admin_users.manage')

  const [meta, setMeta] = useState<AdminUsersMeta | null>(null)
  const [rows, setRows] = useState<EmployeeListItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [accountStatusFilter, setAccountStatusFilter] = useState('all')
  const [invitationStatusFilter, setInvitationStatusFilter] = useState('all')

  const [inviteOpen, setInviteOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailTab, setDetailTab] = useState<EmployeeDetailTab>('overview')

  // Debounce search query so rapid typing does not flood the API.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput.trim())
      setPage(1)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const loadMeta = useCallback(async () => {
    if (!canView) return
    try {
      const m = await fetchAdminUsersMeta()
      setMeta(m)
    } catch {
      // Directory still loads even if meta fails temporarily
    }
  }, [canView])

  const loadDirectory = useCallback(async () => {
    if (!canView) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await listEmployees({
        role: roleFilter,
        search: searchQuery,
        account_status: accountStatusFilter,
        invitation_status: invitationStatusFilter,
        page,
        page_size: PAGE_SIZE,
      })
      setRows(res.results ?? [])
      setTotalCount(res.count ?? 0)
    } catch (err) {
      setError(getApiErrorMessage(err))
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [canView, roleFilter, searchQuery, accountStatusFilter, invitationStatusFilter, page])

  useEffect(() => {
    void loadMeta()
  }, [loadMeta])

  useEffect(() => {
    void loadDirectory()
  }, [loadDirectory])

  if (!canView) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--status-danger-bg)] text-destructive">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-foreground">Super Admin Access Required</h2>
            <p className="text-xs text-muted-foreground">
              Employee management and individual permission overrides are restricted exclusively to Super Admins.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  const openDetail = (emp: EmployeeListItem, tab: EmployeeDetailTab = 'overview') => {
    setDetailTab(tab)
    setSelectedId(emp.id)
  }

  const handleQuickResend = async (emp: EmployeeListItem) => {
    try {
      const res = await resendEmployeeInvite(emp.id)
      toast.success('Invitation queued', {
        description: `A fresh invitation has been queued for ${res.employee.email}.`,
      })
      void loadDirectory()
    } catch (err) {
      toast.error('Unable to resend invitation', { description: getApiErrorMessage(err) })
    }
  }

  const columns: DataTableColumn<EmployeeListItem>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (emp) => (
        <div className="min-w-[180px]">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <span>{emp.full_name}</span>
            {emp.id === user?.id ? <Badge variant="info">You</Badge> : null}
          </div>
          <p className="text-xs text-muted-foreground">{emp.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (emp) => <span className="font-mono text-xs text-foreground">{emp.phone}</span>,
    },
    {
      key: 'role',
      header: 'Role',
      render: (emp) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{emp.role_label}</Badge>
          {emp.role === 'city_manager' ? (
            (emp.assigned_cities ?? []).length > 0 ? (
              <Badge variant="info">{emp.assigned_cities?.join(', ')}</Badge>
            ) : (
              <Badge variant="warning">No city</Badge>
            )
          ) : null}
        </div>
      ),
    },
    {
      key: 'account_status',
      header: 'Account',
      render: (emp) => {
        const badge = formatAccountStatus(emp.account_status)
        return <StatusBadge status={badge.label} tone={badge.tone} />
      },
    },
    {
      key: 'invitation_status',
      header: 'Invitation',
      render: (emp) => {
        const badge = formatInvitationStatus(emp.invitation_status)
        return <StatusBadge status={badge.label} tone={badge.tone} />
      },
    },
    {
      key: 'last_login',
      header: 'Last Login',
      render: (emp) => (
        <span className="text-xs text-muted-foreground">{formatDateTime(emp.last_login)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (emp) => {
        const actions: RowActionItem[] = [
          {
            label: 'View Details',
            icon: <Eye className="h-3.5 w-3.5" />,
            onSelect: () => openDetail(emp, 'overview'),
          },
        ]
        if (canManage) {
          actions.push(
            {
              label: 'Manage Permissions',
              icon: <Shield className="h-3.5 w-3.5" />,
              onSelect: () => openDetail(emp, 'permissions'),
            },
            {
              label: 'Change Role & Lifecycle',
              icon: <UserCog className="h-3.5 w-3.5" />,
              onSelect: () => openDetail(emp, 'actions'),
            },
          )
          if (emp.invitation_accepted_at === null && !emp.is_blocked) {
            actions.push({
              label: 'Resend Invite',
              icon: <MailCheck className="h-3.5 w-3.5" />,
              onSelect: () => void handleQuickResend(emp),
            })
          }
        }
        return (
          <div onClick={(e) => e.stopPropagation()} className="inline-flex justify-end">
            <RowActionMenu actions={actions} ariaLabel={`Actions for ${emp.full_name}`} />
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Employee Management"
        subtitle="Manage internal Admin Portal employees, onboarding invitations, roles, individual permissions, and active sessions."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => void loadDirectory()}
            >
              <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
              Refresh
            </Button>
            {canManage ? (
              <Button size="sm" onClick={() => setInviteOpen(true)}>
                <UserPlus className="h-4 w-4" />
                Invite Employee
              </Button>
            ) : null}
          </>
        }
      />

      <TableToolbar>
        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Search by name, phone, email, or city…"
          ariaLabel="Search employees"
        />

        <Select
          value={roleFilter}
          onValueChange={(v) => {
            setRoleFilter(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[180px]" aria-label="Filter by role">
            <SelectValue placeholder="All Roles" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Roles</SelectItem>
            {(meta?.roles ?? []).map((r) => (
              <SelectItem key={r.code} value={r.code}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={accountStatusFilter}
          onValueChange={(v) => {
            setAccountStatusFilter(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[165px]" aria-label="Filter by account status">
            <SelectValue placeholder="All Accounts" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Account States</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="invited">Invited</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={invitationStatusFilter}
          onValueChange={(v) => {
            setInvitationStatusFilter(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[175px]" aria-label="Filter by invitation status">
            <SelectValue placeholder="All Invitations" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Invite States</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="accepted">Accepted</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="revoked">Revoked</SelectItem>
            <SelectItem value="none">None</SelectItem>
          </SelectContent>
        </Select>
      </TableToolbar>

      <DataTable
        data={rows}
        columns={columns}
        getRowKey={(row) => row.id}
        loading={loading}
        error={error}
        onRetry={() => void loadDirectory()}
        onRowClick={(emp) => openDetail(emp, 'overview')}
        emptyTitle="No matching employees"
        emptyDescription="No administrative employees match the active search or filters."
        emptyAction={
          canManage ? (
            <Button size="sm" onClick={() => setInviteOpen(true)}>
              <UserPlus className="h-4 w-4" />
              Invite Employee
            </Button>
          ) : undefined
        }
        pagination={
          totalCount > 0
            ? {
                page,
                totalPages,
                total: totalCount,
                pageSize: PAGE_SIZE,
                onPageChange: setPage,
              }
            : undefined
        }
      />

      <InviteEmployeeDialog
        open={inviteOpen}
        meta={meta}
        onClose={() => setInviteOpen(false)}
        onCreated={() => {
          setPage(1)
          void loadDirectory()
        }}
      />

      <EmployeeDetailSheet
        open={Boolean(selectedId)}
        employeeId={selectedId}
        currentUserId={user?.id ?? null}
        meta={meta}
        initialTab={detailTab}
        onClose={() => setSelectedId(null)}
        onUpdated={() => {
          void loadDirectory()
        }}
      />
    </div>
  )
}
