import type { Metadata } from 'next'

import { UsersTable } from '~/components/users-table'

export const metadata: Metadata = { title: 'Users' }

export default async function UsersPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <UsersTable />
    </div>
  )
}
