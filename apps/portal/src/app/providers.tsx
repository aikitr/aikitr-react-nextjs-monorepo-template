'use client'

import { AppProviders } from '@aikitr/auth'
import type { Session } from '@aikitr/types'
import * as React from 'react'

import { getClientServices } from '~/lib/services'

/**
 * Thin composition-root wrapper.
 *
 * The provider stack (`ServicesProvider` > `QueryClientProvider` >
 * `AuthProvider`) and its query-cache policy live in `AppProviders`
 * (`@aikitr/auth`). This file only supplies the instance built in
 * `~/lib/services` — the one place in this app that may import the adapter.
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
