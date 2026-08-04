import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'

import { LoginForm } from '~/components/login-form'

export const metadata: Metadata = { title: 'Sign in' }

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-16">
      <LoginForm />
    </div>
  )
}
