'use client'

import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'

import { ServiceError, type Capabilities, type ServiceProvider } from '@aikitr/api-client'

/**
 * Dependency injection for React.
 *
 * The provider instance is built once in the app's composition root
 * (`src/lib/services.ts`) and handed down through context. Components call
 * `useServices()` and receive the `ServiceProvider` *interface* — they cannot
 * reach the Spring adapter, an HTTP client or a token store even if they try,
 * because the boundary guards leave them no import path to one.
 *
 * This is also what makes tests cheap: wrap the tree in
 * `<ServicesProvider services={stub}>` and the entire component graph runs
 * against an object literal — no network stubs, no MSW handlers, no `vi.mock`
 * of a transport layer.
 */
const ServicesContext = createContext<ServiceProvider | null>(null)

ServicesContext.displayName = 'ServicesContext'

export interface ServicesProviderProps {
  services: ServiceProvider
  children: ReactNode
  /**
   * Dispose the provider when the tree unmounts.
   *
   * Off by default: in Next.js the composition root usually owns a singleton
   * that outlives any particular render, and disposing it on a fast-refresh
   * unmount would close realtime channels the next mount expects to find.
   * Turn it on for embedded widgets and Storybook.
   */
  disposeOnUnmount?: boolean
}

export function ServicesProvider({
  services,
  children,
  disposeOnUnmount = false,
}: ServicesProviderProps): ReactNode {
  const latest = useRef(services)
  latest.current = services

  useEffect(() => {
    if (!disposeOnUnmount) return
    return () => {
      void latest.current.dispose?.()
    }
  }, [disposeOnUnmount])

  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>
}

/**
 * Throws when unmounted rather than returning `null`.
 *
 * A missing provider is a wiring bug, not a runtime state. Returning null
 * would push an `if (!services)` branch into every hook and component, and the
 * real error would surface far from its cause.
 */
export function useServices(): ServiceProvider {
  const services = useContext(ServicesContext)

  if (!services) {
    throw new ServiceError({
      code: 'NOT_IMPLEMENTED',
      message:
        'useServices() was called outside a <ServicesProvider>. Wrap the tree in the app ' +
        'composition root — usually app/[locale]/layout.tsx.',
    })
  }

  return services
}

/** Non-throwing variant, for code that legitimately runs both in and out of the tree. */
export function useOptionalServices(): ServiceProvider | null {
  return useContext(ServicesContext)
}

/**
 * Feature detection, as a hook.
 *
 * ```tsx
 * const { realtime } = useCapabilities()
 * return realtime ? <LiveFeed /> : <PollingFeed />
 * ```
 *
 * Capabilities are a *deployment* switch, not a backend switch: the same Spring
 * gateway may or may not expose the SSE endpoint, object storage or the billing
 * module depending on how it is configured. Branching on the capability keeps
 * the UI correct in every environment; branching on a backend name would not,
 * and there is only one name to branch on anyway.
 */
export function useCapabilities(): Capabilities {
  return useServices().capabilities
}

/** Narrow, memoised accessors — save a `.user` on every render and keep call sites short. */
export function useAuthService(): ServiceProvider['auth'] {
  const services = useServices()
  return useMemo(() => services.auth, [services])
}

export function useUserService(): ServiceProvider['user'] {
  const services = useServices()
  return useMemo(() => services.user, [services])
}

export function useTenantService(): ServiceProvider['tenant'] {
  const services = useServices()
  return useMemo(() => services.tenant, [services])
}

export function useStorageService(): ServiceProvider['storage'] {
  const services = useServices()
  return useMemo(() => services.storage, [services])
}

export function useNotificationService(): ServiceProvider['notification'] {
  const services = useServices()
  return useMemo(() => services.notification, [services])
}

export function usePaymentService(): ServiceProvider['payment'] {
  const services = useServices()
  return useMemo(() => services.payment, [services])
}
