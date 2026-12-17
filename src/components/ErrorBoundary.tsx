import { Component, type ErrorInfo, type ReactNode } from 'react'

import { attemptStaleChunkRecovery, isChunkLoadError } from '@/lib/chunkRecovery'
import { reportAdminException } from '@/lib/monitoring'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, _errorInfo: ErrorInfo) {
    if (isChunkLoadError(error)) {
      const recovery = attemptStaleChunkRecovery()
      if (!recovery.reloaded) {
        reportAdminException(error, "admin-chunk-load-error")
      }
      return
    }
    reportAdminException(error, "admin-error-boundary")
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null })
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      const isChunkError = isChunkLoadError(this.state.error)
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false
      const heading = isChunkError
        ? isOffline
          ? 'Connection offline'
          : 'New Admin update available'
        : 'Something went wrong'
      const body = isChunkError
        ? isOffline
          ? 'This page could not be loaded because your device is offline. Reconnect and refresh to continue.'
          : 'A newer version of Carryoo Admin has been deployed. Refresh this tab to load the updated page.'
        : 'A client-side error occurred while rendering this view. You can reload the page to continue.'

      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '60vh',
            padding: '2rem',
            textAlign: 'center',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <h2 style={{ fontSize: '1.5rem', fontWeight: 600, color: '#0f172a', marginBottom: '0.75rem' }}>
            {heading}
          </h2>
          <p style={{ color: '#64748b', maxWidth: 460, marginBottom: '1.5rem', lineHeight: 1.5 }}>
            {body}
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                padding: '0.625rem 1.25rem',
                backgroundColor: '#2563eb',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              {isChunkError ? 'Refresh Now' : 'Reload Page'}
            </button>
            {isChunkError ? (
              <button
                type="button"
                onClick={() => {
                  window.location.assign('/')
                }}
                style={{
                  padding: '0.625rem 1.25rem',
                  backgroundColor: '#f1f5f9',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Go to Dashboard
              </button>
            ) : null}
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
