import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'

import { UsersTable } from '~/components/users-table'

export const metadata: Metadata = { title: 'Users' }

export default async function UsersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <UsersTable />
    </div>
  )
}
