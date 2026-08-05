import { getServerSession } from '@aikitr/auth/server'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { ProfileForm } from '~/components/profile-form'
import { createServerServices } from '~/lib/services'

export const metadata: Metadata = { title: 'Profile' }

/**
 * Server-side guard (defense in depth; this app has no auth middleware).
 *
 * The profile is signed-in only. The locale is read from the segment so the
 * redirect lands on the localized login route. `redirect()` throws
 * `NEXT_REDIRECT`, which Next sends to the login page rather than `error.tsx`.
 */
export default async function ProfilePage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params

  const services = createServerServices()
  const session = await getServerSession(services)
  if (!session) redirect(`/${locale}/login`)

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <ProfileForm />
    </div>
  )
}
