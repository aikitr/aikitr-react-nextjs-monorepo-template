/**
 * `@aikitr/auth` — session state and authorisation for the UI.
 *
 * Layer 5. It depends on `@aikitr/services` (the contract) and knows nothing
 * about Supabase, Spring Security or Firebase Auth. Swapping the backend does
 * not change a line in this package, nor in any component that uses it.
 *
 * ```tsx
 * <ServicesProvider services={services}>
 *   <AuthProvider initialSession={session} onSignedOut={() => router.push('/login')}>
 *     <App />
 *   </AuthProvider>
 * </ServicesProvider>
 * ```
 */

export {
  AppProviders,
  type AppProvidersProps,
} from './app-providers'

export {
  AuthProvider,
  useAuth,
  useIsAuthenticated,
  usePermission,
  useSession,
  useUser,
  type AppSession,
  type AuthContextValue,
  type AuthProviderProps,
} from './auth-context'

export {
  Authorized,
  RequireAuth,
  RequirePermission,
  RequireRole,
  type GuardProps,
  type RequirePermissionProps,
  type RequireRoleProps,
} from './guards'

export {
  can,
  canAll,
  canAny,
  permissionsForRole,
  roleAtLeast,
  ROLE_PERMISSIONS,
  ROLE_RANK,
} from './permissions'
