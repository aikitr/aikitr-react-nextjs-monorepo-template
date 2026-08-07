'use client'

import { AppProviders } from '@aikitr/auth'
import type { Session } from '@aikitr/types'
import * as React from 'react'

import { getClientServices } from '~/lib/services'

/**
 * Thin composition-root wrapper.
 *
 * `AppProviders` (in `@aikitr/auth`) owns the provider stack —
 * `ServicesProvider` > `QueryClientProvider` > `AuthProvider` — and the query
 * cache policy. This file only supplies the instance built in `~/lib/services`
 * and the two knobs that are genuinely app-specific.
 *
 * The back-office edits data other operators are looking at, so its query cache
 * is deliberately tighter than the portal's (`staleTime` 10s, refetch on focus).
 */
export function Providers({
  children,
  initialSession,
}: {
  children: React.ReactNode
  initialSession?: Session | null
}) {
  const services = React.useMemo(() => getClientServices(), [])

  return (
    <AppProviders
      services={services}
      initialSession={initialSession ?? null}
      staleTime={10_000}
      refetchOnWindowFocus
    >
      {children}
    </AppProviders>
  )
}
