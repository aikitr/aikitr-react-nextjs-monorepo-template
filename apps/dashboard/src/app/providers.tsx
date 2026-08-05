'use client'

import { AppProviders, type AppSession } from '@aikitr/auth'
import { getClientServices } from '~/lib/services'
import * as React from 'react'

/**
 * Thin composition-root wrapper.
 *
 * `AppProviders` (`@aikitr/auth`) owns the provider stack and the query-cache
 * policy — including the signed-out behaviour, which clears the React Query
 * cache and redirects to `/login` so the next sign-in never sees a previous
 * user's data. This file only names the backend via `getClientServices`.
 *
 * `initialSession` is typed `AppSession`, which resolves through the
 * `AppUserRegistry` augmentation in `~/lib/services` to `Session<UserProfile>`
 * for this app.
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
