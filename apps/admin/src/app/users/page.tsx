import { getServerSession } from '@aikitr/auth/server'
import { roleAtLeast } from '@aikitr/auth/permissions'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { UsersAdmin } from '~/components/users-admin'
import { resolveAdminRole } from '~/lib/resolve-role'
import { createServerServices } from '~/lib/services'

export const metadata: Metadata = { title: 'Users' }

/**
 * Server-side guard (defense in depth; this app has no auth middleware).
 *
 * Reads the session per-request and redirects unauthenticated operators to
 * `/login`. The admin user console is owner/admin-only, so a signed-in user
 * without at least the `admin` role is bounced as well — `redirect()` throws
 * `NEXT_REDIRECT`, which Next routes to the login page rather than `error.tsx`.
 */
export default async function UsersPage() {
  const services = createServerServices()
  const session = await getServerSession(services)
  if (!session) redirect('/login')
  if (!roleAtLeast(resolveAdminRole(session), 'admin')) redirect('/login?expired=1')

  return <UsersAdmin />
}
