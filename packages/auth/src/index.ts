/**
 * `@aikitr/auth` — dependency injection, session state and authorisation.
 *
 * Layer 3. It depends on `@aikitr/api-client` for the *contract* surface
 * (`ServiceProvider`, `ServiceError`) and knows nothing about Spring Security,
 * HTTP, JWT parsing or token storage — all of that lives behind the adapter in
 * `@aikitr/api-client/spring`, which this package never imports.
 *
 * Two concerns live here because they are inseparable in practice: the React
 * context that carries the `ServiceProvider` down the tree, and the session
 * state that reads from it.
 *
 * ```tsx
 * // Composition root wires the provider; everything below consumes it.
 * <AppProviders services={services} initialSession={session}>
 *   <App />
 * </AppProviders>
 * ```
 */

export { AppProviders, type AppProvidersProps } from './app-providers'

export {
  AuthProvider,
  defaultResolveRole,
  useAuth,
  useIsAuthenticated,
  usePermission,
  useSession,
  useUser,
  type AuthContextValue,
  type AuthProviderProps,
} from './auth-context'

export {
  ServicesProvider,
  useAuthService,
  useCapabilities,
  useNotificationService,
  useOptionalServices,
  usePaymentService,
  useServices,
  useStorageService,
  useTenantService,
  useUserService,
  type ServicesProviderProps,
} from './services-context'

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
