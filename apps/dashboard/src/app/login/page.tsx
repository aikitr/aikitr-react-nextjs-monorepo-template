import { Skeleton } from '@aikitr/ui'
import type { Metadata } from 'next'
import { Suspense } from 'react'

import { SignInForm } from '~/components/sign-in-form'

export const metadata: Metadata = { title: 'Sign in' }

/**
 * Each app keeps its own sign-in screen rather than sharing one component.
 *
 * That is deliberate: login is where branding, legal copy, SSO buttons and
 * post-login routing diverge most between a public portal, an internal
 * back-office and a customer workspace. What *is* shared is everything that
 * matters — `useAuth().login`, the `ServiceError` vocabulary and the form
 * primitives. The duplicated part is the 40 lines that should differ.
 */
export default function LoginPage() {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <Suspense fallback={<Skeleton className="h-72 w-full max-w-sm rounded-xl" />}>
        <SignInForm />
      </Suspense>
    </div>
  )
}
