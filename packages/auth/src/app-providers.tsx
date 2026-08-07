'use client'

import { isServiceError, type ServiceProvider } from '@aikitr/api-client'
import type { PermissionKey, Session, SystemRoleName } from '@aikitr/types'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { AuthProvider } from './auth-context'
import { ServicesProvider } from './services-context'

export interface AppProvidersProps {
  services: ServiceProvider
  children: React.ReactNode
  initialSession?: Session | null
  /**
   * Override the default signed-out behaviour. The default clears the React
   * Query cache (server state belongs to the session that fetched it, so a
   * stale cache would briefly surface the previous user's data) and redirects
   * to `/login`, appending `?expired=1` when the session expired.
   */
  onSignedOut?: (reason: 'signed-out' | 'session-expired') => void
  /** Query staleness window in ms. Apps with multi-operator writes may lower it. */
  staleTime?: number
  /** Refetch on window focus. Defaults to false (matches portal/dashboard). */
  refetchOnWindowFocus?: boolean
  /** How to derive a role from the session (mirrors `AuthProvider.resolveRole`). */
  resolveRole?: (session: Session | null) => SystemRoleName | null
  /** Extra permissions from a custom role, merged over the system role. */
  extraPermissions?: readonly PermissionKey[]
}

/**
 * The provider stack every app renders once, near the root.
 *
 * This is the runtime shared by all three apps — `ServicesProvider`,
 * `AuthProvider` and the React Query client are compiled once and reused. The
 * only app-specific input is the `services` instance built in that app's
 * composition root (`src/lib/services.ts`); everything else — retry policy,
 * cache lifetime, the signed-out cache purge — lives here as a single source
 * of truth, so a change to the strategy no longer has to be copied across
 * three files.
 */
export function AppProviders({
  services,
  children,
  initialSession,
  onSignedOut,
  staleTime = 30_000,
  refetchOnWindowFocus = false,
  resolveRole,
  extraPermissions,
}: AppProvidersProps) {
  const router = useRouter()

  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime,
            refetchOnWindowFocus,
            retry: (failureCount, error) =>
              isServiceError(error) && !error.isRetryable ? false : failureCount < 2,
          },
          mutations: { retry: false },
        },
      })
  )

  const handleSignedOut = React.useCallback(
    (reason: 'signed-out' | 'session-expired') => {
      // Drop every cached response before navigating: server state belongs to
      // the session that fetched it, and leaving it in place would show the
      // previous user's data to whoever signs in next on this device.
      queryClient.clear()
      if (onSignedOut) {
        onSignedOut(reason)
        return
      }
      router.replace(reason === 'session-expired' ? '/login?expired=1' : '/login')
    },
    [queryClient, router, onSignedOut]
  )

  return (
    <ServicesProvider services={services}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider
          initialSession={initialSession ?? null}
          onSignedOut={handleSignedOut}
          // Spread rather than pass `undefined`: `exactOptionalPropertyTypes`
          // makes `resolveRole={undefined}` a type error, and passing it would
          // also shadow `AuthProvider`'s own default.
          {...(resolveRole ? { resolveRole } : {})}
          {...(extraPermissions ? { extraPermissions } : {})}
        >
          {children}
        </AuthProvider>
      </QueryClientProvider>
    </ServicesProvider>
  )
}
