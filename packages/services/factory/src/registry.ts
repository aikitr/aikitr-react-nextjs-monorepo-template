import { ServiceError, type ServiceProvider, type ServiceProviderName } from '@aikitr/services-core'

import type { ProviderConfigMap } from './config'

/**
 * A provider, reduced to the only two things the factory needs to know:
 * what it is called, and how to build it.
 */
export interface ProviderDefinition<TName extends ServiceProviderName = ServiceProviderName> {
  readonly name: TName
  readonly create: (config: ProviderConfigMap[TName]) => ServiceProvider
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
  [K in ServiceProviderName]: ProviderDefinition<K>
}[ServiceProviderName]

/** Identity helper that pins `name` to a literal type. */
export function defineProvider<TName extends ServiceProviderName>(
  definition: ProviderDefinition<TName>
): ProviderDefinition<TName> {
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
