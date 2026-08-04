import type { BaseProviderConfig, ServiceProviderName } from '@aikitr/services-core'
import type { FirebaseProviderConfig } from '@aikitr/services-firebase'
import type { MockProviderConfig } from '@aikitr/services-mock'
import type { SelfhostedProviderConfig } from '@aikitr/services-selfhosted'
import type { SupabaseProviderConfig } from '@aikitr/services-supabase'

/**
 * The one place that knows every provider's config shape.
 *
 * Note these are **type-only** imports. With `verbatimModuleSyntax` they are
 * guaranteed to be erased, so naming all four providers here costs nothing at
 * runtime and does not drag any SDK into a bundle.
 */
export interface ProviderConfigMap {
  supabase: SupabaseProviderConfig
  selfhosted: SelfhostedProviderConfig
  firebase: FirebaseProviderConfig
  mock: MockProviderConfig
}

export type ProviderConfigFor<TName extends ServiceProviderName> = ProviderConfigMap[TName]

/** Config for some or all providers — what `createServicesFromEnv` consumes. */
export type PartialProviderConfigMap = {
  [K in ServiceProviderName]?: ProviderConfigMap[K]
}

/**
 * True when `T` has at least one required property.
 *
 * Used to make `config` mandatory for providers that genuinely need it
 * (Supabase needs a URL; self-hosted needs a base URL) and optional for those
 * that do not (mock, firebase). The alternative — always optional, throw at
 * runtime — moves a compile-time error to a production one.
 */
type HasRequiredKeys<T> = Partial<T> extends T ? false : true

export type ConfigSlot<TName extends ServiceProviderName> =
  HasRequiredKeys<ProviderConfigMap[TName]> extends true
    ? { config: ProviderConfigMap[TName] }
    : { config?: ProviderConfigMap[TName] }

/**
 * Fields every provider understands, applied underneath the specific config.
 *
 * Lets the composition root set `logger` and `defaultLocale` once instead of
 * repeating them per provider branch.
 */
export type SharedProviderConfig = BaseProviderConfig

export function mergeProviderConfig<TName extends ServiceProviderName>(
  shared: SharedProviderConfig | undefined,
  config: ProviderConfigMap[TName] | undefined
): ProviderConfigMap[TName] {
  // Specific config wins over shared defaults.
  return { ...shared, ...config } as ProviderConfigMap[TName]
}
