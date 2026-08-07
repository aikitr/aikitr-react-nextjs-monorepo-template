'use client'

import { AppProviders } from '@aikitr/auth'
import type { Session } from '@aikitr/types'
import * as React from 'react'

import { getClientServices } from '~/lib/services'

/**
 * Thin composition-root wrapper.
 *
 * `AppProviders` (`@aikitr/auth`) owns the provider stack and the query-cache
 * policy — including the signed-out behaviour, which clears the React Query
 * cache and redirects to `/login` so the next sign-in never sees a previous
 * user's data. This file only supplies the instance built in `~/lib/services`.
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
    <AppProviders services={services} initialSession={initialSession ?? null}>
      {children}
    </AppProviders>
  )
}
