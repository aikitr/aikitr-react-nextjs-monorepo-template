import { PageHeader } from '@aikitr/ui'
import { getServerSession } from '@aikitr/auth/server'
import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { NotificationFeed } from '~/components/notification-feed'
import { createServerServices } from '~/lib/services'

export const metadata: Metadata = { title: 'Notifications' }

/**
 * Server-side guard (defense in depth; this app has no auth middleware).
 *
 * Signed-in only — `redirect('/login')` on a missing session. `redirect()`
 * throws `NEXT_REDIRECT`, which Next routes to the login page rather than
 * `error.tsx`.
 */
export default async function NotificationsPage() {
  const services = createServerServices()
  const session = await getServerSession(services)
  if (!session) redirect('/login')

  const t = await getTranslations('notifications')

  return (
    <>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <NotificationFeed limit={50} />
    </>
  )
}
