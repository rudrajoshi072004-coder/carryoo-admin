import { api, fetchAllPages, getApiErrorMessage } from '../client'

export type ReconciliationRun = {
  id: string
  status: 'running' | 'completed' | 'partial' | 'failed' | string
  scope: string[]
  window_start: string
  window_end: string
  started_at: string
  completed_at: string | null
  records_examined: number
  matched_records: number
  automatically_reconciled: number
  exceptions_detected: number
  provider_unavailable: number
}

export type ReconciliationException = {
  id: string
  run_id: string
  resource_type: string
  resource_id: string
  category: string
  discrepancy_type: string
  expected_value: string
  actual_value: string
  severity: 'low' | 'medium' | 'high' | 'critical' | string
  resolution_state: 'open' | 'investigating' | 'resolved' | 'accepted' | string
  first_detected_at: string
  last_checked_at: string
  provider_reference: string
  redacted_audit: unknown[]
}

export async function fetchReconciliationOverview() {
  const { data } = await api.get<{
    last_completed_run: ReconciliationRun | null
    open_exception_count: number
    provider_unavailable_count: number
  }>('/admin/portal/reconciliation/overview/')
  return data
}

function hasRowId(value: unknown): value is { id: string } {
  return typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string'
}

export async function fetchReconciliationRuns() {
  return fetchAllPages<ReconciliationRun>(
    '/admin/portal/reconciliation/runs/',
    undefined,
    (value): value is ReconciliationRun => hasRowId(value) && 'status' in value && typeof value.status === 'string',
    (run) => run.id,
  )
}

export async function fetchReconciliationExceptions(params?: {
  category?: string
  severity?: string
  resolution?: string
}) {
  return fetchAllPages<ReconciliationException>(
    '/admin/portal/reconciliation/exceptions/',
    params,
    (value): value is ReconciliationException => hasRowId(value) &&
      'resolution_state' in value && typeof value.resolution_state === 'string',
    (exception) => exception.id,
  )
}

export async function startReconciliationRun() {
  try {
    const { data } = await api.post<{ id: string; status: string }>('/admin/portal/reconciliation/run/', {})
    return data
  } catch (err) {
    throw new Error(getApiErrorMessage(err))
  }
}

export async function updateReconciliationException(id: string, resolutionState: string) {
  try {
    const { data } = await api.patch<{ id: string; resolution_state: string }>(
      '/admin/portal/reconciliation/exceptions/',
      { id, resolution_state: resolutionState },
    )
    return data
  } catch (err) {
    throw new Error(getApiErrorMessage(err))
  }
}
