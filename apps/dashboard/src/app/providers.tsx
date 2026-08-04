'use client'

import { AuthProvider } from '@aikitr/auth'
import { ServicesProvider } from '@aikitr/services/react'
import { isServiceError } from '@aikitr/services-core'
import type { Session } from '@aikitr/types'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { getClientServices } from '~/lib/services'

export function Providers({
  children,
  initialSession,
}: {
  children: React.ReactNode
  initialSession?: Session | null
}) {
  const router = useRouter()

  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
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

  const handleSignedOut = React.useCallback(
    (reason: 'signed-out' | 'session-expired') => {
      // Drop every cached response before navigating: server state belongs to
      // the session that fetched it, and leaving it in place would show the
      // previous user's data to whoever signs in next on this device.
      queryClient.clear()
      router.replace(reason === 'session-expired' ? '/login?expired=1' : '/login')
    },
    [queryClient, router],
  )

  return (
    <ServicesProvider services={services}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider initialSession={initialSession ?? null} onSignedOut={handleSignedOut}>
          {children}
        </AuthProvider>
      </QueryClientProvider>
    </ServicesProvider>
  )
}
