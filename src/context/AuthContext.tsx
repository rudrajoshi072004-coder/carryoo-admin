import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { AuthUser } from '../api/types'
import {
  SESSION_INVALIDATED_EVENT,
  bumpSessionEpoch,
  clearSession,
  getSessionEpoch,
  getStoredAccessToken,
  getStoredRefreshToken,
  getStoredUser,
  persistSession,
  setLoggingOut,
} from '../api/client'
import { fetchMe, loginForAdmin, logoutForAdmin } from '../api/services/auth'
import { invalidateCache } from '../lib/queryCache'
import { isAdminRole } from '../utils/adminRoles'

type AuthContextValue = {
  user: AuthUser | null
  isAuthenticated: boolean
  isAdmin: boolean
  loading: boolean
  permissions: string[]
  allowedRoutes: string[]
  assignedCities: string[]
  hasPermission: (permission: string) => boolean
  hasAnyPermission: (permissions: string[]) => boolean
  canAccessRoute: (pathname: string) => boolean
  refreshSessionUser: () => Promise<void>
  login: (phone: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const REVALIDATE_INTERVAL_MS = 60_000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser())
  const [loading, setLoading] = useState(true)
  const lastVerifiedAtRef = useRef<number>(0)
  const syncInFlightRef = useRef<Promise<void> | null>(null)

  const syncFromServer = useCallback((isInitial = false) => {
    if (syncInFlightRef.current) return syncInFlightRef.current

    const run = async () => {
      const token = getStoredAccessToken()
      const stored = getStoredUser()
      if (!token || !stored) {
        clearSession()
        setUser(null)
        if (isInitial) setLoading(false)
        return
      }

      const epochAtStart = getSessionEpoch()
      try {
        const me = await fetchMe()
        if (epochAtStart !== getSessionEpoch()) return

        if (!isAdminRole(me.role)) {
          clearSession()
          invalidateCache()
          setUser(null)
          return
        }

        const currentToken = getStoredAccessToken()
        const refresh = getStoredRefreshToken()
        const synced: AuthUser = {
          id: me.id,
          phone: me.phone,
          role: me.role,
          city: me.city,
          name: me.name,
          assigned_cities: Array.isArray(me.assigned_cities) ? me.assigned_cities : [],
          permissions: Array.isArray(me.permissions) ? me.permissions : [],
          allowed_routes: Array.isArray(me.allowed_routes) ? me.allowed_routes : [],
        }
        if (currentToken && refresh) {
          persistSession(currentToken, refresh, synced)
        }
        lastVerifiedAtRef.current = Date.now()
        setUser(synced)
      } catch {
        if (epochAtStart !== getSessionEpoch()) return
        clearSession()
        invalidateCache()
        setUser(null)
      } finally {
        if (isInitial) setLoading(false)
        syncInFlightRef.current = null
      }
    }

    syncInFlightRef.current = run()
    return syncInFlightRef.current
  }, [])

  useEffect(() => {
    void syncFromServer(true)
  }, [syncFromServer])

  useEffect(() => {
    const onInvalidated = () => {
      invalidateCache()
      setUser(null)
      setLoading(false)
    }
    window.addEventListener(SESSION_INVALIDATED_EVENT, onInvalidated)
    return () => window.removeEventListener(SESSION_INVALIDATED_EVENT, onInvalidated)
  }, [])

  useEffect(() => {
    const onFocus = () => {
      if (!getStoredAccessToken()) return
      if (Date.now() - lastVerifiedAtRef.current < REVALIDATE_INTERVAL_MS) return
      void syncFromServer(false)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [syncFromServer])

  const login = useCallback(async (phone: string, password: string) => {
    bumpSessionEpoch()
    invalidateCache()
    const session = await loginForAdmin(phone, password)
    if (!isAdminRole(session.user?.role)) {
      clearSession()
      throw new Error('Administrative role is required to sign in.')
    }
    persistSession(session.access, session.refresh, session.user)
    lastVerifiedAtRef.current = Date.now()
    setUser(session.user)
  }, [])

  const logout = useCallback(async () => {
    const refresh = getStoredRefreshToken()
    setLoggingOut(true)
    bumpSessionEpoch()
    try {
      await logoutForAdmin(refresh)
    } catch {
      // Always clear local session even if server revocation fails.
    } finally {
      clearSession()
      invalidateCache()
      setUser(null)
      setLoggingOut(false)
    }
  }, [])

  const permissions = useMemo(() => {
    return Array.isArray(user?.permissions) ? user.permissions : []
  }, [user])

  const allowedRoutes = useMemo(() => {
    return Array.isArray(user?.allowed_routes) ? user.allowed_routes : []
  }, [user])

  const assignedCities = useMemo(() => {
    return Array.isArray(user?.assigned_cities) ? user.assigned_cities : []
  }, [user])

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user || !isAdminRole(user.role)) return false
      return permissions.includes(permission)
    },
    [permissions, user],
  )

  const hasAnyPermission = useCallback(
    (required: string[]) => {
      if (!user || !isAdminRole(user.role)) return false
      return required.some((perm) => permissions.includes(perm))
    },
    [permissions, user],
  )

  const canAccessRoute = useCallback(
    (pathname: string) => {
      if (!user || !isAdminRole(user.role)) return false
      const normalized = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
      if (normalized === '/admin-users') {
        return allowedRoutes.includes(normalized) && permissions.includes('admin_users.view')
      }
      return allowedRoutes.includes(normalized)
    },
    [allowedRoutes, permissions, user],
  )

  const refreshSessionUser = useCallback(async () => {
    await syncFromServer(false)
  }, [syncFromServer])

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isAdmin: isAdminRole(user?.role),
      loading,
      permissions,
      allowedRoutes,
      assignedCities,
      hasPermission,
      hasAnyPermission,
      canAccessRoute,
      refreshSessionUser,
      login,
      logout,
    }),
    [
      user,
      loading,
      permissions,
      allowedRoutes,
      assignedCities,
      hasPermission,
      hasAnyPermission,
      canAccessRoute,
      refreshSessionUser,
      login,
      logout,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
