'use client'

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

import { ServiceError, isServiceError, type OAuthRedirect } from '@aikitr/api-client'
import {
  SYSTEM_ROLES,
  type AuthStatus,
  type EmailPasswordCredentials,
  type OAuthLoginOptions,
  type PermissionKey,
  type RegisterInput,
  type ResetPasswordInput,
  type Session,
  type SystemRoleName,
  type UpdatePasswordInput,
  type UserProfile,
  type UUID,
} from '@aikitr/types'

import { can, canAll, canAny, roleAtLeast } from './permissions'
import { useServices } from './services-context'

export interface AuthContextValue {
  status: AuthStatus
  session: Session | null
  user: UserProfile | null
  tenantId: UUID | null
  role: SystemRoleName | null
  /** Last failure from an auth action. Cleared on the next successful call. */
  error: ServiceError | null

  isAuthenticated: boolean
  isLoading: boolean

  can: (permission: PermissionKey) => boolean
  canAll: (permissions: readonly PermissionKey[]) => boolean
  canAny: (permissions: readonly PermissionKey[]) => boolean
  roleAtLeast: (minimum: SystemRoleName) => boolean

  login: (credentials: EmailPasswordCredentials) => Promise<Session>
  loginWithOAuth: (options: OAuthLoginOptions) => Promise<OAuthRedirect>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<Session | null>
  requestPasswordReset: (input: ResetPasswordInput) => Promise<void>
  updatePassword: (input: UpdatePasswordInput) => Promise<void>
  /** Re-read the session from the provider without forcing a token refresh. */
  reload: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)
AuthContext.displayName = 'AuthContext'

export interface AuthProviderProps {
  children: ReactNode
  /**
   * Session resolved on the server and serialised into the tree.
   *
   * Without it the first client render is `status: 'loading'` and the shell
   * flashes its signed-out state before `getSession()` resolves. With it the
   * first paint is already correct.
   */
  initialSession?: Session | null
  /**
   * How to derive a role from the session.
   *
   * The default reads `session.user.metadata.role`, which is where the Spring
   * adapter puts the gateway's `attributes` bag (see `mapUserDTO`). Override it
   * when your deployment carries the role somewhere else — a JWT claim you
   * decode yourself, a separate `/me/roles` call cached on the session, or a
   * tenant-scoped mapping:
   *
   * ```tsx
   * <AuthProvider resolveRole={(s) => readRole(s?.user.metadata['authorities'])}>
   * ```
   */
  resolveRole?: (session: Session | null) => SystemRoleName | null
  /** Extra permissions from a custom role, merged over the system role. */
  extraPermissions?: readonly PermissionKey[]
  /** Called on SIGNED_OUT / SESSION_EXPIRED — usually `router.push('/login')`. */
  onSignedOut?: (reason: 'signed-out' | 'session-expired') => void
}

function isSystemRole(value: unknown): value is SystemRoleName {
  return typeof value === 'string' && (SYSTEM_ROLES as readonly string[]).includes(value)
}

/**
 * Default role lookup: `session.user.metadata.role`.
 *
 * `metadata` is `Record<string, unknown>` by design — the gateway is free to
 * put anything in it — so the value is validated against `SYSTEM_ROLES` rather
 * than cast. An unknown or missing role yields `null`, which every permission
 * helper treats as "no access", so a misconfigured backend fails closed.
 */
export function defaultResolveRole(session: Session | null): SystemRoleName | null {
  const raw = session?.user.metadata['role']
  return isSystemRole(raw) ? raw : null
}

/**
 * Session state for the whole app.
 *
 * The important property of this component is what it does *not* import: no
 * HTTP client, no token parsing, no knowledge of the Spring gateway. It talks
 * to `services.auth`, which is injected by `<ServicesProvider>` — so the same
 * file backs production and a test that swaps in a stub provider.
 */
export function AuthProvider({
  children,
  initialSession = null,
  resolveRole = defaultResolveRole,
  extraPermissions = [],
  onSignedOut,
}: AuthProviderProps): ReactNode {
  const services = useServices()

  const [session, setSession] = useState<Session | null>(initialSession)
  const [status, setStatus] = useState<AuthStatus>(initialSession ? 'authenticated' : 'loading')
  const [error, setError] = useState<ServiceError | null>(null)

  // Keep the latest callback without making it an effect dependency, so a
  // parent re-render never tears down the auth subscription.
  const onSignedOutRef = useRef(onSignedOut)
  onSignedOutRef.current = onSignedOut

  const applySession = useCallback((next: Session | null) => {
    setSession(next)
    setStatus(next ? 'authenticated' : 'unauthenticated')
  }, [])

  /**
   * Bootstrap + subscribe.
   *
   * Guarded by `active` because React 19 StrictMode mounts effects twice in
   * development; without it, a slow `getSession()` from the first mount can
   * resolve after the second mount and overwrite fresher state.
   */
  useEffect(() => {
    let active = true

    const bootstrap = async (): Promise<void> => {
      try {
        const current = await services.auth.getSession()
        if (!active) return
        applySession(current)
      } catch (caught) {
        if (!active) return
        // A failed bootstrap means "we do not know", which for a session is
        // indistinguishable from signed out. Surface the error but do not
        // trap the user on a permanent spinner.
        setError(isServiceError(caught) ? caught : ServiceError.from(caught))
        applySession(null)
      }
    }

    void bootstrap()

    const unsubscribe = services.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return

      applySession(nextSession)

      if (event === 'SIGNED_OUT') onSignedOutRef.current?.('signed-out')
      if (event === 'SESSION_EXPIRED') onSignedOutRef.current?.('session-expired')
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [services, applySession])

  /** Run an auth action, normalising the error and keeping `error` in sync. */
  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T> => {
    try {
      const result = await action()
      setError(null)
      return result
    } catch (caught) {
      const normalised = isServiceError(caught) ? caught : ServiceError.from(caught)
      setError(normalised)
      throw normalised
    }
  }, [])

  const login = useCallback(
    async (credentials: EmailPasswordCredentials) => {
      const next = await run(() => services.auth.login(credentials))
      // The provider emits SIGNED_IN, but not synchronously. Applying it here
      // makes `await login()` immediately observable to the caller.
      applySession(next)
      return next
    },
    [run, services, applySession]
  )

  const loginWithOAuth = useCallback(
    (options: OAuthLoginOptions) => run(() => services.auth.loginWithOAuth(options)),
    [run, services]
  )

  const register = useCallback(
    async (input: RegisterInput) => {
      const result = await run(() => services.auth.register(input))
      if (result.session) applySession(result.session)
    },
    [run, services, applySession]
  )

  const logout = useCallback(async () => {
    await run(() => services.auth.logout())
    applySession(null)
  }, [run, services, applySession])

  const refresh = useCallback(async () => {
    const next = await run(() => services.auth.refreshSession())
    applySession(next)
    return next
  }, [run, services, applySession])

  const reload = useCallback(async () => {
    const next = await run(() => services.auth.getSession())
    applySession(next)
  }, [run, services, applySession])

  const requestPasswordReset = useCallback(
    (input: ResetPasswordInput) => run(() => services.auth.requestPasswordReset(input)),
    [run, services]
  )

  const updatePassword = useCallback(
    (input: UpdatePasswordInput) => run(() => services.auth.updatePassword(input)),
    [run, services]
  )

  const role = useMemo(() => resolveRole(session), [resolveRole, session])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      tenantId: session?.tenantId ?? null,
      role,
      error,
      isAuthenticated: status === 'authenticated',
      isLoading: status === 'loading',
      can: (permission) => can(role, permission, extraPermissions),
      canAll: (permissions) => canAll(role, permissions, extraPermissions),
      canAny: (permissions) => canAny(role, permissions, extraPermissions),
      roleAtLeast: (minimum) => roleAtLeast(role, minimum),
      login,
      loginWithOAuth,
      register,
      logout,
      refresh,
      requestPasswordReset,
      updatePassword,
      reload,
    }),
    [
      status,
      session,
      role,
      error,
      extraPermissions,
      login,
      loginWithOAuth,
      register,
      logout,
      refresh,
      requestPasswordReset,
      updatePassword,
      reload,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) {
    throw new Error('useAuth() must be used inside an <AuthProvider>.')
  }
  return value
}

/** Convenience selectors — they keep components from destructuring six fields. */
export function useUser(): UserProfile | null {
  return useAuth().user
}

export function useSession(): Session | null {
  return useAuth().session
}

export function useIsAuthenticated(): boolean {
  return useAuth().isAuthenticated
}

export function usePermission(permission: PermissionKey): boolean {
  return useAuth().can(permission)
}
