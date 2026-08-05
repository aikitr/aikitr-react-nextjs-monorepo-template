import { ServiceError, type ServiceProvider, type ServiceProviderName } from '@aikitr/services-core'
import type { EnvSource } from '@aikitr/utils'

import {
  mergeProviderConfig,
  type ConfigSlot,
  type PartialProviderConfigMap,
  type ProviderConfigMap,
  type SharedProviderConfig,
} from './config'
import { providerConfigFromEnv, resolveProviderName } from './env'
import {
  resolveDefinition,
  type AnyProviderDefinition,
  type ProviderRegistry,
  type ProviderUserType,
} from './registry'

export interface CreateServicesBaseOptions {
  /** Applied under the provider-specific config. */
  shared?: SharedProviderConfig
  /**
   * Restrict resolution to an explicit set instead of the global registry.
   *
   * This is the bundle-size lever: pass `[supabaseProvider]` and no other
   * provider package is ever imported, so nothing else can end up in the
   * client chunk.
   */
  registry?: readonly AnyProviderDefinition[] | ProviderRegistry
}

export type CreateServicesOptions<TName extends ServiceProviderName = ServiceProviderName> = {
  provider: TName
} & ConfigSlot<TName> &
  CreateServicesBaseOptions

/**
 * The seam.
 *
 * ```ts
 * const services = createServices({ provider: 'supabase', config: { url, anonKey } })
 * const profile = await services.user.getProfile()
 * ```
 *
 * Everything above this line is backend-specific. Everything below it —
 * hooks, components, pages, tests — only ever sees `ServiceProvider`.
 * Swapping Supabase for Spring Cloud is a change to this call and nothing
 * else.
 *
 * Returns a **new** instance every time. That matters on the server: sharing
 * one authenticated client between concurrent requests is how sessions leak
 * between users. Use `getBrowserServices` when you want a singleton, and only
 * in the browser.
 */
export function createServices<TName extends ServiceProviderName>(
  options: CreateServicesOptions<TName>
): ServiceProvider<ProviderUserType[TName]> {
  const definition = resolveDefinition(options.provider, options.registry)

  const config = mergeProviderConfig<TName>(
    options.shared,
    (options as { config?: ProviderConfigMap[TName] }).config
  )

  /**
   * The one unavoidable cast.
   *
   * `definition` is a union of four `{ name, create }` pairs and TypeScript
   * cannot prove that the member we just looked up by name is the one whose
   * `create` accepts `ProviderConfigMap[TName]` — the name/config correlation
   * lives in `ProviderConfigMap`, which the compiler will not use to narrow a
   * runtime lookup. The invariant is enforced at registration time by
   * `defineProvider`, so the cast is safe and confined to this line.
   */
  const create = definition.create as (
    config: ProviderConfigMap[TName]
  ) => ServiceProvider<ProviderUserType[TName]>

  return create(config)
}

export interface CreateServicesFromEnvOptions<
  TDef extends AnyProviderDefinition = AnyProviderDefinition,
> extends Omit<CreateServicesBaseOptions, 'registry'> {
  /**
   * Explicit environment snapshot.
   *
   * In a Next.js client bundle you must pass an object literal built from
   * literal `process.env.NEXT_PUBLIC_*` accesses — see the note at the top of
   * `env.ts`.
   */
  env?: EnvSource
  /** Used when no `SERVICE_PROVIDER` variable is present. */
  fallback?: TDef['name']
  /** Override or supplement the config derived from the environment. */
  configs?: PartialProviderConfigMap
  /** Restrict resolution to an explicit set instead of the global registry. */
  registry?: readonly TDef[] | ProviderRegistry
}

/**
 * Same seam, driven by `SERVICE_PROVIDER` / `NEXT_PUBLIC_SERVICE_PROVIDER`.
 *
 * ## Read the return type before you reach for this
 *
 * The backend is picked at **runtime**, so the compiler cannot know which
 * one you got — the user type is therefore the union of every backend the
 * registry can produce. That is not a wart, it is the honest consequence of
 * "each provider surfaces its own native user":
 *
 * ```ts
 * // registry: [supabaseProvider, mockProvider]   → both native to `UserProfile`
 * createServicesFromEnv({ registry })             // ServiceProvider<UserProfile>  ✅
 *
 * // registry: [selfhostedProvider, mockProvider] → Spring DTO *or* UserProfile
 * createServicesFromEnv({ registry })             // ServiceProvider<UserDTO | UserProfile>
 * //                                                 every read site now needs a narrow ⚠️
 * ```
 *
 * None of the apps in this repo use it: each pins one backend, which is also
 * what `AppUserRegistry` and `scripts/check-boundaries.mjs` assume. It stays
 * exported for harnesses and CI matrices that legitimately late-bind.
 *
 * When that union shows up, the type system is telling you the app has not
 * actually decided on a backend. Pin it with
 * `createServices({ provider: 'selfhosted', … })` instead — one line in the
 * composition root, and every downstream hook, page and test gets the exact
 * backend-native shape with no re-narrowing.
 *
 * Env-driven selection stays supported for the cases where late binding is the
 * point: dev harnesses, CI matrices, and deployments that genuinely run the
 * *same* user shape on two backends.
 */
export function createServicesFromEnv<TDef extends AnyProviderDefinition = AnyProviderDefinition>(
  options: CreateServicesFromEnvOptions<TDef> = {}
): ServiceProvider<ProviderUserType[TDef['name']]> {
  const env = options.env ?? (process.env as EnvSource)
  const provider = resolveProviderName({
    env,
    ...(options.fallback ? { fallback: options.fallback } : {}),
  })

  const derived = providerConfigFromEnv(provider, env)
  const explicit = options.configs ?? {}

  const config = {
    ...derived[provider],
    ...explicit[provider],
  } as ProviderConfigMap[typeof provider]

  const services = createServices({
    provider,
    config,
    ...(options.shared ? { shared: options.shared } : {}),
    ...(options.registry ? { registry: options.registry } : {}),
  } as CreateServicesOptions<typeof provider>)

  /**
   * `provider` is a runtime string, so `createServices` widens to the union
   * over *all* provider names while the caller only offered `TDef`. The
   * narrowing is enforced at runtime instead: `resolveDefinition` throws
   * `NOT_IMPLEMENTED` when the environment names a provider that is not in
   * the registry, so the value can never be outside `TDef`.
   */
  return services as ServiceProvider<ProviderUserType[TDef['name']]>
}

// ---------------------------------------------------------------------------
// Browser singleton
// ---------------------------------------------------------------------------

/**
 * Storage for the tab singleton.
 *
 * Typed as `unknown` on purpose: this slot outlives any single call, so it
 * cannot carry the caller's `TUser`. An app pins one backend, so in practice
 * every `getBrowserServices` call in a bundle passes the same shape — the two
 * casts below re-attach it at the boundary.
 */
let browserInstance: unknown = null

/**
 * One provider instance per browser tab.
 *
 * Deliberately **not** available on the server. A module-level singleton in a
 * Node process is shared by every concurrent request, so an authenticated
 * client cached there would serve one user's session to another. Server code
 * must call `createServices` per request, or pass `context.accessToken`.
 *
 * Generic in the user type so a pinned app keeps its backend-native shape:
 * `getBrowserServices(() => createServices({ provider: 'selfhosted', … }))`
 * returns `ServiceProvider<UserDTO>`, not a flattened `User`.
 */
export function getBrowserServices<TUser>(
  factory: () => ServiceProvider<TUser>
): ServiceProvider<TUser> {
  if (typeof window === 'undefined') {
    throw new ServiceError({
      code: 'NOT_IMPLEMENTED',
      message:
        'getBrowserServices() was called on the server. Module-level singletons are ' +
        'shared across concurrent requests and would leak sessions between users. ' +
        'Call createServices() per request instead.',
    })
  }

  browserInstance ??= factory()
  return browserInstance as ServiceProvider<TUser>
}

/** Tear the singleton down — sign-out, hot reload, and tests. */
export async function resetBrowserServices(): Promise<void> {
  const current = browserInstance as { dispose?: () => void | Promise<void> } | null
  browserInstance = null
  await current?.dispose?.()
}
