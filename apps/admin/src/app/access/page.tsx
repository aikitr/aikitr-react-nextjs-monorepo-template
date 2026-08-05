import { getServerSession } from '@aikitr/auth/server'
import { roleAtLeast } from '@aikitr/auth/permissions'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { AccessExplorer } from '~/components/access-explorer'
import { resolveAdminRole } from '~/lib/resolve-role'
import { createServerServices } from '~/lib/services'

export const metadata: Metadata = { title: 'Access' }

/**
 * Server-side guard (defense in depth; this app has no auth middleware).
 *
 * Owner/admin-only surface. Unauthenticated operators go to `/login`; signed-in
 * users below the `admin` rank are bounced too. `redirect()` throws
 * `NEXT_REDIRECT`, which Next sends to the login page rather than `error.tsx`.
 */
export default async function AccessPage() {
  const services = createServerServices()
  const session = await getServerSession(services)
  if (!session) redirect('/login')
  if (!roleAtLeast(resolveAdminRole(session), 'admin')) redirect('/login?expired=1')

  return <AccessExplorer />
}
