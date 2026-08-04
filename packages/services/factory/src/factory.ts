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
import { resolveDefinition, type AnyProviderDefinition, type ProviderRegistry } from './registry'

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
): ServiceProvider {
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
  const create = definition.create as (config: ProviderConfigMap[TName]) => ServiceProvider

  return create(config)
}

export interface CreateServicesFromEnvOptions extends CreateServicesBaseOptions {
  /**
   * Explicit environment snapshot.
   *
   * In a Next.js client bundle you must pass an object literal built from
   * literal `process.env.NEXT_PUBLIC_*` accesses — see the note at the top of
   * `env.ts`.
   */
  env?: EnvSource
  /** Used when no `SERVICE_PROVIDER` variable is present. */
  fallback?: ServiceProviderName
  /** Override or supplement the config derived from the environment. */
  configs?: PartialProviderConfigMap
}

/**
 * Same seam, driven by `SERVICE_PROVIDER` / `NEXT_PUBLIC_SERVICE_PROVIDER`.
 *
 * This is the form that makes "swap the backend" a deployment concern rather
 * than a code change: the same build runs on Supabase in staging and on the
 * on-premise Spring Cloud cluster in production.
 */
export function createServicesFromEnv(options: CreateServicesFromEnvOptions = {}): ServiceProvider {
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

  return createServices({
    provider,
    config,
    ...(options.shared ? { shared: options.shared } : {}),
    ...(options.registry ? { registry: options.registry } : {}),
  } as CreateServicesOptions<typeof provider>)
}

// ---------------------------------------------------------------------------
// Browser singleton
// ---------------------------------------------------------------------------

let browserInstance: ServiceProvider | null = null

/**
 * One provider instance per browser tab.
 *
 * Deliberately **not** available on the server. A module-level singleton in a
 * Node process is shared by every concurrent request, so an authenticated
 * client cached there would serve one user's session to another. Server code
 * must call `createServices` per request, or pass `context.accessToken`.
 */
export function getBrowserServices(factory: () => ServiceProvider): ServiceProvider {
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
  return browserInstance
}

/** Tear the singleton down — sign-out, hot reload, and tests. */
export async function resetBrowserServices(): Promise<void> {
  const current = browserInstance
  browserInstance = null
  await current?.dispose?.()
}
