'use client'

import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'

import {
  ServiceError,
  type ProviderCapabilities,
  type ServiceProvider,
} from '@aikitr/services-core'

/**
 * Dependency injection for React.
 *
 * The provider instance is built once in the app's composition root and handed
 * down through context. Components call `useServices()` and receive an
 * interface — they cannot reach a Supabase client even if they try, because
 * there is no import path to one from `apps/*`.
 *
 * This is also what makes tests trivial: wrap the tree in
 * `<ServicesProvider services={createMockServices()}>` and the entire
 * component graph runs against an in-memory backend with no network stubs, no
 * MSW handlers, no `vi.mock` of a transport layer.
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
 * This is the honest alternative to `if (provider === 'supabase')`. Code that
 * branches on capabilities keeps working when a fifth provider appears; code
 * that branches on provider names does not.
 */
export function useCapabilities(): ProviderCapabilities {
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
