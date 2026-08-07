import { ServiceError, type ServiceProvider } from '../contracts'

/**
 * Storage for the tab singleton.
 *
 * Module-level, which is exactly why the guard below exists.
 */
let browserInstance: ServiceProvider | null = null

/**
 * One provider instance per browser tab.
 *
 * Deliberately **not** available on the server. A module-level singleton in a
 * Node process is shared by every concurrent request, so an authenticated
 * client cached there would serve one user's session to another. Server code
 * calls `createSpringServices()` per request, or passes `context.accessToken`.
 *
 * ```ts
 * export const services = () => getBrowserServices(() => createSpringServices(config))
 * ```
 */
export function getBrowserServices(factory: () => ServiceProvider): ServiceProvider {
  if (typeof window === 'undefined') {
    throw new ServiceError({
      code: 'NOT_IMPLEMENTED',
      message:
        'getBrowserServices() was called on the server. Module-level singletons are ' +
        'shared across concurrent requests and would leak sessions between users. ' +
        'Call createSpringServices() per request instead.',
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
