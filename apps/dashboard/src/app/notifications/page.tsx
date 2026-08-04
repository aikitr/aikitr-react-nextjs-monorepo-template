import { PageHeader } from '@aikitr/ui'
import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'

import { NotificationFeed } from '~/components/notification-feed'

export const metadata: Metadata = { title: 'Notifications' }

export default async function NotificationsPage() {
  const t = await getTranslations('notifications')

  return (
    <>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <NotificationFeed limit={50} />
    </>
  )
}
