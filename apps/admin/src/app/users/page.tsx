import type { Metadata } from 'next'

import { UsersAdmin } from '~/components/users-admin'

export const metadata: Metadata = { title: 'Users' }

/**
 * Thin server shell. All interaction lives in the client island below, which
 * keeps the route's server bundle to almost nothing while the page itself
 * stays a Server Component (free metadata, free streaming).
 */
export default function UsersPage() {
  return <UsersAdmin />
}
