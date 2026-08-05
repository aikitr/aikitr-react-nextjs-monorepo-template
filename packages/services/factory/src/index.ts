/**
 * `@aikitr/services` — the composition root's toolbox.
 *
 * Layer 4: it is the only package allowed to know that Supabase, Spring Cloud
 * and Firebase all exist. Everything above it (`@aikitr/auth`,
 * `@aikitr/hooks`, `@aikitr/ui`, `apps/*`) receives a `ServiceProvider` and
 * cannot tell them apart.
 *
 * ## Two ways to wire it
 *
 * **Lean** — the app ships one backend and you want the smallest bundle:
 *
 * ```ts
 * import { createServices } from '@aikitr/services'
 * import { supabaseProvider } from '@aikitr/services/supabase'
 *
 * export const services = createServices({
 *   provider: 'supabase',
 *   config: { url, anonKey },
 *   registry: [supabaseProvider],
 * })
 * ```
 *
 * **Configurable** — the backend is chosen at deploy time:
 *
 * ```ts
 * import { createServicesFromEnv } from '@aikitr/services/auto'
 *
 * export const services = createServicesFromEnv({ env })
 * ```
 *
 * The second form registers all four providers, which costs one extra SDK in
 * the client bundle (`@supabase/supabase-js`; the self-hosted, Firebase and
 * mock packages carry no third-party runtime dependency). That is the price
 * of flipping backends without a rebuild — pay it deliberately.
 */

export {
  createServices,
  createServicesFromEnv,
  getBrowserServices,
  resetBrowserServices,
  type CreateServicesBaseOptions,
  type CreateServicesFromEnvOptions,
  type CreateServicesOptions,
} from './factory'

export {
  clearProviderRegistry,
  createRegistry,
  defineProvider,
  getDefaultRegistry,
  registerProvider,
  registerProviders,
  registeredProviderNames,
  resolveDefinition,
  type AnyProviderDefinition,
  type ProviderDefinition,
  type ProviderRegistry,
  type ProviderUserType,
} from './registry'

export {
  assertPinnedProvider,
  firebaseConfigFromEnv,
  providerConfigFromEnv,
  resolveProviderName,
  selfhostedConfigFromEnv,
  supabaseConfigFromEnv,
  PROVIDER_ENV_KEYS,
  type ResolveProviderNameOptions,
} from './env'

export {
  mergeProviderConfig,
  type ConfigSlot,
  type PartialProviderConfigMap,
  type ProviderConfigFor,
  type ProviderConfigMap,
  type SharedProviderConfig,
} from './config'

/**
 * Re-exported so consumers never import `@aikitr/services-core` directly for
 * the everyday types. One import, one mental model.
 */
export {
  hasErrorCode,
  isServiceError,
  ServiceError,
  SERVICE_ERROR_CODES,
  SERVICE_PROVIDER_NAMES,
  type AppUser,
  type AppUserRegistry,
  type IdentifiableUser,
  type OAuthRedirect,
  type ProviderCapabilities,
  type RequestContext,
  type ServiceErrorCode,
  type ServiceLogger,
  type ServiceProvider,
  type ServiceProviderName,
  type Services,
} from '@aikitr/services-core'
