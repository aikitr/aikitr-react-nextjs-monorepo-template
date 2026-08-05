'use client'

import { AppProviders, type AppSession } from '@aikitr/auth'
import { getClientServices } from '~/lib/services'
import * as React from 'react'

/**
 * Thin composition-root wrapper.
 *
 * The provider stack (`ServicesProvider` > `QueryClientProvider` >
 * `AuthProvider`) and its query-cache policy live in `AppProviders`
 * (`@aikitr/auth`). This file only names the backend via `getClientServices`.
 *
 * `initialSession` is typed `AppSession`, which resolves through the
 * `AppUserRegistry` augmentation in `~/lib/services` to `Session<UserProfile>`
 * for this app — so the server layout cannot hand down a session whose user
 * shape does not match what Supabase actually returns.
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
    <AppProviders services={services} initialSession={initialSession ?? null}>
      {children}
    </AppProviders>
  )
}
