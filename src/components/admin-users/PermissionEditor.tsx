import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Lock, RotateCcw, ShieldAlert } from 'lucide-react'
import type { AdminUsersMeta } from '@/api/types'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { SearchInput } from '@/components/shared/SearchInput'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  buildOverrideMaps,
  computeEffectivePermissions,
  extractAllowDenyForRole,
  groupPermissionsForEditor,
  type OverrideTriState,
} from './roleCatalog'

type PermissionEditorProps = {
  meta: AdminUsersMeta
  role: string
  initialAllow: string[]
  initialDeny: string[]
  disabled?: boolean
  disabledNotice?: string | null
  mode?: 'standalone' | 'embedded'
  saving?: boolean
  onOverridesChange?: (next: { allow: string[]; deny: string[] }) => void
  onSave?: (allow: string[], deny: string[], reason: string) => Promise<void>
}

export function PermissionEditor({
  meta,
  role,
  initialAllow,
  initialDeny,
  disabled = false,
  disabledNotice = null,
  mode = 'standalone',
  saving = false,
  onOverridesChange,
  onSave,
}: PermissionEditorProps) {
  const [overrides, setOverrides] = useState<Record<string, OverrideTriState>>(() =>
    buildOverrideMaps(initialAllow, initialDeny),
  )
  const [search, setSearch] = useState('')
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})
  const [confirmOpen, setConfirmOpen] = useState(false)

  const initialKey = useMemo(
    () => `${role}::${[...initialAllow].sort().join(',')}::${[...initialDeny].sort().join(',')}`,
    [role, initialAllow, initialDeny],
  )

  useEffect(() => {
    setOverrides(buildOverrideMaps(initialAllow, initialDeny))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey])

  const ceilingSet = useMemo(() => new Set(meta.role_ceilings[role] ?? []), [meta, role])
  const defaultsSet = useMemo(() => new Set(meta.role_defaults[role] ?? []), [meta, role])
  const recoverySet = useMemo(() => new Set(meta.recovery_permissions ?? []), [meta])

  const { allow: normalizedAllow, deny: normalizedDeny } = useMemo(
    () => extractAllowDenyForRole(role, meta, overrides),
    [role, meta, overrides],
  )

  const effectiveSet = useMemo(
    () => computeEffectivePermissions(role, meta, overrides),
    [role, meta, overrides],
  )

  const isDirty = useMemo(() => {
    const base = extractAllowDenyForRole(role, meta, buildOverrideMaps(initialAllow, initialDeny))
    return (
      base.allow.join(',') !== normalizedAllow.join(',') ||
      base.deny.join(',') !== normalizedDeny.join(',')
    )
  }, [role, meta, initialAllow, initialDeny, normalizedAllow, normalizedDeny])

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = q
      ? meta.permissions.filter(
          (p) =>
            p.code.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            p.module.toLowerCase().includes(q),
        )
      : meta.permissions
    return groupPermissionsForEditor(filtered)
  }, [meta.permissions, search])

  const applyOverrides = (next: Record<string, OverrideTriState>) => {
    setOverrides(next)
    if (onOverridesChange) {
      onOverridesChange(extractAllowDenyForRole(role, meta, next))
    }
  }

  const handleStateChange = (code: string, target: OverrideTriState) => {
    if (disabled) return
    if (target === 'allow' && !ceilingSet.has(code)) return
    if (target === 'deny' && role === 'super_admin' && recoverySet.has(code)) return

    const next = { ...overrides }
    if (target === 'inherit') {
      delete next[code]
    } else {
      next[code] = target
    }
    applyOverrides(next)
  }

  const handleReset = () => {
    if (disabled) return
    applyOverrides({})
  }

  const setAllExpanded = (expanded: boolean) => {
    const next: Record<string, boolean> = {}
    for (const g of groups) next[g.key] = expanded
    setExpandedGroups(next)
  }

  const isGroupExpanded = (key: string) => {
    if (search.trim()) return true
    if (key in expandedGroups) return expandedGroups[key]
    return true
  }

  return (
    <div className="space-y-3">
      {disabledNotice ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300/60 bg-[var(--status-warning-bg)] px-3 py-2.5 text-xs text-[var(--status-warning-text)]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{disabledNotice}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>
            Effective: <strong className="text-foreground tabular-nums">{effectiveSet.size}</strong>
          </span>
          <span>•</span>
          <span>
            Role ceiling: <strong className="text-foreground tabular-nums">{ceilingSet.size}</strong>
          </span>
          <span>•</span>
          <span>
            Overrides:{' '}
            <strong className="text-foreground tabular-nums">
              {normalizedAllow.length + normalizedDeny.length}
            </strong>
          </span>
          {isDirty && mode === 'standalone' ? (
            <Badge variant="warning">Unsaved changes</Badge>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <Button type="button" variant="ghost" size="sm" onClick={() => setAllExpanded(true)}>
            Expand all
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setAllExpanded(false)}>
            Collapse all
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || (normalizedAllow.length === 0 && normalizedDeny.length === 0)}
            onClick={handleReset}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset defaults
          </Button>
        </div>
      </div>

      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Filter permissions by code or description…"
        ariaLabel="Filter permissions"
        className="max-w-none"
      />

      {groups.length === 0 ? (
        <div className="rounded-lg border border-border bg-muted/30 p-6 text-center text-xs text-muted-foreground">
          No permissions match &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="space-y-2">
          {groups.map((group) => {
            const open = isGroupExpanded(group.key)
            const enabledInGroup = group.permissions.filter((p) => effectiveSet.has(p.code)).length
            return (
              <div key={group.key} className="overflow-hidden rounded-xl border border-border bg-card">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedGroups((prev) => ({ ...prev, [group.key]: !open }))
                  }
                  className="flex w-full items-center justify-between gap-2 bg-muted/40 px-3.5 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-muted/70 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    {open ? (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span>{group.label}</span>
                  </span>
                  <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                    {enabledInGroup} / {group.permissions.length}
                  </span>
                </button>

                {open ? (
                  <div className="divide-y divide-border">
                    {group.permissions.map((perm) => {
                      const inCeiling = ceilingSet.has(perm.code)
                      const isDefault = defaultsSet.has(perm.code)
                      const isProtected = role === 'super_admin' && recoverySet.has(perm.code)
                      const currentState: OverrideTriState = overrides[perm.code] ?? 'inherit'
                      const isEffective = effectiveSet.has(perm.code)

                      return (
                        <div
                          key={perm.code}
                          className={cn(
                            'flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between',
                            !inCeiling && 'bg-muted/20 opacity-75',
                          )}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-medium text-foreground">
                                {perm.code}
                              </span>
                              {isDefault ? (
                                <Badge variant="outline" className="text-[10px]">
                                  Role default
                                </Badge>
                              ) : null}
                              {!inCeiling ? (
                                <Badge variant="secondary" className="text-[10px]">
                                  <Lock className="mr-1 h-2.5 w-2.5" />
                                  Above role ceiling
                                </Badge>
                              ) : null}
                              {isProtected ? (
                                <Badge variant="info" className="text-[10px]">
                                  Protected recovery
                                </Badge>
                              ) : null}
                            </div>
                            <p className="text-xs text-muted-foreground">{perm.description}</p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <div
                              role="group"
                              aria-label={`Override for ${perm.code}`}
                              className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5 text-[11px]"
                            >
                              {(['inherit', 'allow', 'deny'] as const).map((opt) => {
                                const optDisabled =
                                  disabled ||
                                  (opt === 'allow' && !inCeiling) ||
                                  (opt === 'deny' && (!inCeiling || isProtected))
                                const active = currentState === opt
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    disabled={optDisabled}
                                    aria-pressed={active}
                                    onClick={() => handleStateChange(perm.code, opt)}
                                    className={cn(
                                      'rounded-md px-2 py-1 font-medium capitalize transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40',
                                      active && opt === 'inherit' && 'bg-card text-foreground shadow-xs',
                                      active &&
                                        opt === 'allow' &&
                                        'bg-emerald-600 text-white shadow-xs',
                                      active &&
                                        opt === 'deny' &&
                                        'bg-destructive text-destructive-foreground shadow-xs',
                                      !active && 'text-muted-foreground hover:text-foreground',
                                    )}
                                  >
                                    {opt}
                                  </button>
                                )
                              })}
                            </div>

                            <Badge
                              variant={isEffective ? 'success' : 'secondary'}
                              className="w-16 justify-center text-[11px]"
                            >
                              {isEffective ? 'Allowed' : 'Denied'}
                            </Badge>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {mode === 'standalone' ? (
        <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
          <Button
            type="button"
            disabled={disabled || !isDirty || saving || !onSave}
            onClick={() => setConfirmOpen(true)}
          >
            {saving ? 'Saving…' : 'Save Permissions'}
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        title="Save individual permission overrides?"
        description="Saving permission changes updates this employee's effective access immediately and revokes their active sessions so they must re-authenticate."
        confirmLabel="Save & Revoke Sessions"
        withReason
        reasonLabel="Reason (optional)"
        reasonPlaceholder="Document why individual permissions were customized…"
        onConfirm={async (reason) => {
          if (onSave) {
            await onSave(normalizedAllow, normalizedDeny, reason ?? '')
          }
        }}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  )
}
