'use client'

import { AuthProvider } from '@aikitr/auth'
import { ServicesProvider } from '@aikitr/services/react'
import { isServiceError } from '@aikitr/services-core'
import type { Session } from '@aikitr/types'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as React from 'react'

import { getClientServices } from '~/lib/services'

/**
 * Client-side provider stack. Order matters:
 *
 *   ServicesProvider   → supplies `services.*` (the adapter)
 *     QueryClient      → caches whatever those services return
 *       AuthProvider   → uses services.auth, publishes session + permissions
 *
 * `initialSession` is handed down from the server layout so the first paint is
 * already authenticated — no spinner flash, no layout shift.
 */
export function Providers({
  children,
  initialSession,
}: {
  children: React.ReactNode
  initialSession?: Session | null
}) {
  // useState (not useMemo) — a QueryClient must survive re-renders, and must
  // never be module-level in an SSR app or requests would share a cache.
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: (failureCount, error) => {
              // The shared error vocabulary pays off here: one retry policy
              // that is correct for every backend.
              if (isServiceError(error) && !error.isRetryable) return false
              return failureCount < 2
            },
          },
          mutations: { retry: false },
        },
      }),
  )

  const services = React.useMemo(() => getClientServices(), [])

  return (
    <ServicesProvider services={services}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider initialSession={initialSession ?? null}>{children}</AuthProvider>
      </QueryClientProvider>
    </ServicesProvider>
  )
}
