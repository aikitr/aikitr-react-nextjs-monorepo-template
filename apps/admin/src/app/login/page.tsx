import { Skeleton } from '@aikitr/ui'
import type { Metadata } from 'next'
import { Suspense } from 'react'

import { AdminLoginForm } from '~/components/admin-login-form'

export const metadata: Metadata = { title: 'Sign in' }

/**
 * The Suspense boundary is mandatory, not decorative: `AdminLoginForm` calls
 * `useSearchParams()`, and Next.js refuses to statically render a page whose
 * client tree reads search params without one. Without it `next build` fails.
 */
export default function LoginPage() {
  return (
    <Suspense fallback={<Skeleton className="h-80 w-full max-w-sm rounded-xl" />}>
      <AdminLoginForm />
    </Suspense>
  )
}
