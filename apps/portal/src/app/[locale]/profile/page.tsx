import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'

import { ProfileForm } from '~/components/profile-form'

export const metadata: Metadata = { title: 'Profile' }

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <ProfileForm />
    </div>
  )
}
