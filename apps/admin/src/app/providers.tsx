'use client'

import { AppProviders, type AppSession } from '@aikitr/auth'
import { getClientServices } from '~/lib/services'
import { resolveAdminRole } from '~/lib/resolve-role'
import * as React from 'react'

/**
 * Thin composition-root wrapper.
 *
 * `AppProviders` (in `@aikitr/auth`) owns the provider stack — `ServicesProvider`
 * > `QueryClientProvider` > `AuthProvider` — and the query cache policy. This
 * file only names the backend (`getClientServices`) and the one app-specific
 * fact `AppProviders` cannot know: Spring Boot keeps the role in the DTO's
 * `attributes`, so we hand it `resolveAdminRole` (see `~/lib/resolve-role`).
 *
 * The back-office edits data other operators are looking at, so its query cache
 * is deliberately tighter than the portal's (`staleTime` 10s, refetch on focus).
 */
export function Providers({
  children,
  initialSession,
}: {
  children: React.ReactNode
  initialSession?: AppSession | null
}) {
  const services = React.useMemo(() => getClientServices(), [])

  return (
    <AppProviders
      services={services}
      initialSession={initialSession ?? null}
      resolveRole={resolveAdminRole}
      staleTime={10_000}
      refetchOnWindowFocus
    >
      {children}
    </AppProviders>
  )
}
