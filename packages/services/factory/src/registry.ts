import { ServiceError, type ServiceProvider, type ServiceProviderName } from '@aikitr/services-core'
import type { UserDTO } from '@aikitr/services-selfhosted'
import type { UserProfile } from '@aikitr/types'

import type { ProviderConfigMap } from './config'

/**
 * The backend-native user type each provider surfaces.
 *
 * This is the heart of "don't force a unified domain model": the contract
 * layer (`AuthService<TUser>`) is generic, and each provider names its own
 * native user shape here. An app pins exactly one backend, so it receives
 * `ServiceProvider<ProviderUserType['selfhosted']>` (a Spring `UserDTO`),
 * `ServiceProvider<ProviderUserType['supabase']>`, etc. — never a flattened
 * `User` it has to re-narrow.
 *
 * To opt a provider into its native type, give its `create` a concrete
 * `ServiceProvider<X>` return type; `defineProvider` infers `X` from it.
 *
 * Note that `supabase`, `firebase` and `mock` genuinely share `UserProfile`:
 * Supabase merges the auth record with the `profiles` row, the mock store is
 * seeded with the same records, and the Firebase scaffold targets a mirrored
 * `users/{uid}` document. That is a *fact about those three backends*, not an
 * imposed common model — `selfhosted` sits right next to them with a wholly
 * different `UserDTO` and nothing has to reconcile them.
 */
export interface ProviderUserType {
  supabase: UserProfile
  selfhosted: UserDTO
  firebase: UserProfile
  mock: UserProfile
}

/**
 * A provider, reduced to the only two things the factory needs to know:
 * what it is called, and how to build it.
 */
export interface ProviderDefinition<
  TName extends ServiceProviderName = ServiceProviderName,
  TUser = ProviderUserType[TName],
> {
  readonly name: TName
  readonly create: (config: ProviderConfigMap[TName]) => ServiceProvider<TUser>
}

/**
 * The union of all four concrete definitions.
 *
 * Why not just `ProviderDefinition[]`? Because `create` is contravariant in
 * its parameter: under `strictFunctionTypes`, a
 * `(c: SupabaseProviderConfig) => …` is *not* assignable to a
 * `(c: SupabaseProviderConfig | SelfhostedProviderConfig | …) => …`.
 * Mapping over the names first keeps each member's config narrow, so a mixed
 * array type-checks without a cast at the registration site.
 */
export type AnyProviderDefinition = {
  [K in ServiceProviderName]: ProviderDefinition<K, ProviderUserType[K]>
}[ServiceProviderName]

/** Identity helper that pins `name` and the native user type to literal types. */
export function defineProvider<
  TName extends ServiceProviderName,
  TUser = ProviderUserType[TName],
>(definition: ProviderDefinition<TName, TUser>): ProviderDefinition<TName, TUser> {
  return definition
}

export type ProviderRegistry = ReadonlyMap<ServiceProviderName, AnyProviderDefinition>

export function createRegistry(
  definitions: readonly AnyProviderDefinition[]
): Map<ServiceProviderName, AnyProviderDefinition> {
  const map = new Map<ServiceProviderName, AnyProviderDefinition>()
  for (const definition of definitions) map.set(definition.name, definition)
  return map
}

/**
 * Process-wide registry, populated either by `@aikitr/services/auto` or by the
 * app's own `registerProvider` calls.
 *
 * A module-level mutable map is normally a smell. Here it buys the thing the
 * whole architecture is for: the app can be configured by an environment
 * variable rather than by an import, and the provider packages an app never
 * registers stay out of its bundle entirely.
 */
const defaultRegistry = new Map<ServiceProviderName, AnyProviderDefinition>()

export function registerProvider(definition: AnyProviderDefinition): void {
  defaultRegistry.set(definition.name, definition)
}

export function registerProviders(...definitions: readonly AnyProviderDefinition[]): void {
  for (const definition of definitions) registerProvider(definition)
}

export function getDefaultRegistry(): ProviderRegistry {
  return defaultRegistry
}

export function registeredProviderNames(): ServiceProviderName[] {
  return [...defaultRegistry.keys()]
}

/** Test seam. Never call this from application code. */
export function clearProviderRegistry(): void {
  defaultRegistry.clear()
}

export function resolveDefinition(
  name: ServiceProviderName,
  registry?: readonly AnyProviderDefinition[] | ProviderRegistry
): AnyProviderDefinition {
  const found = Array.isArray(registry)
    ? (registry as readonly AnyProviderDefinition[]).find((entry) => entry.name === name)
    : ((registry as ProviderRegistry | undefined) ?? defaultRegistry).get(name)

  if (found) return found

  const available = Array.isArray(registry)
    ? (registry as readonly AnyProviderDefinition[]).map((entry) => entry.name)
    : [...(((registry as ProviderRegistry | undefined) ?? defaultRegistry).keys() ?? [])]

  throw new ServiceError({
    code: 'NOT_IMPLEMENTED',
    message:
      `Service provider "${name}" is not registered. ` +
      (available.length > 0
        ? `Registered: ${available.join(', ')}. `
        : 'No providers are registered. ') +
      `Either import "@aikitr/services/auto" to register all of them, or import ` +
      `"@aikitr/services/${name}" and pass it via the "registry" option.`,
    details: { requested: name, available },
  })
}
