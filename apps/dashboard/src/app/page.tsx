import { PageHeader } from '@aikitr/ui'
import { getServerSession } from '@aikitr/auth/server'
import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { MetricCards } from '~/components/metric-cards'
import { NotificationFeed } from '~/components/notification-feed'
import { createServerServices } from '~/lib/services'

export const metadata: Metadata = { title: 'Overview' }

/**
 * Server-side guard (defense in depth; this app has no auth middleware).
 *
 * The dashboard is signed-in only. `redirect()` throws `NEXT_REDIRECT`, which
 * Next sends to `/login` instead of `error.tsx`, so the boundary component
 * stays reserved for genuine render/runtime failures.
 */
export default async function DashboardPage() {
  const services = createServerServices()
  const session = await getServerSession(services)
  if (!session) redirect('/login')

  const t = await getTranslations('overview')

  return (
    <>
      <PageHeader title={t('title')} description={t('subtitle')} />

      {/*
        Two client islands, one Server Component page. The shell, the heading
        and the metadata cost zero client JS; only the parts that actually need
        state and subscriptions ship as components.
      */}
      <MetricCards />

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <NotificationFeed limit={8} />
      </div>
    </>
  )
}
