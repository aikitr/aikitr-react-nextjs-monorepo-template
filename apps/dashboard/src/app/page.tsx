import { PageHeader } from '@aikitr/ui'
import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'

import { MetricCards } from '~/components/metric-cards'
import { NotificationFeed } from '~/components/notification-feed'

export const metadata: Metadata = { title: 'Overview' }

export default async function DashboardPage() {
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
