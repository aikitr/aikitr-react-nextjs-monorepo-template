'use client'

import { AuthProvider } from '@aikitr/auth'
import { ServicesProvider } from '@aikitr/services/react'
import { isServiceError } from '@aikitr/services-core'
import type { Session } from '@aikitr/types'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as React from 'react'

import { getClientServices } from '~/lib/services'

/**
 * Identical to `apps/portal/src/app/providers.tsx` apart from the import of
 * `getClientServices` — which resolves to a different backend. Worth pausing
 * on: the entire client runtime is provider-agnostic.
 */
export function Providers({
  children,
  initialSession,
}: {
  children: React.ReactNode
  initialSession?: Session | null
}) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Back-office data is edited by other operators while you look at
            // it, so this is tighter than the portal's 30s.
            staleTime: 10_000,
            refetchOnWindowFocus: true,
            retry: (failureCount, error) => {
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
