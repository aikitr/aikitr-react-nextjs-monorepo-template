import { NextIntlClientProvider } from 'next-intl'
import { getMessages, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { routing } from '~/i18n/routing'
import { Providers } from '../providers'
import { SiteHeader } from '~/components/site-header'
import '../globals.css'

export const metadata: Metadata = {
  title: {
    default: 'Aikitr Portal',
    template: '%s · Aikitr Portal',
  },
  description: 'Production-grade React monorepo template with swappable backends.',
}

/** Pre-render every locale at build time instead of on first request. */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }))
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!(routing.locales as readonly string[]).includes(locale)) notFound()

  // Required for static rendering of Server Components that read translations.
  setRequestLocale(locale)

  // `next-intl` reads the request locale set above. Pull the messages the
  // client components (SiteHeader, etc.) need and hand them to the provider.
  const messages = await getMessages()

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers>
            <div className="flex min-h-dvh flex-col">
              <SiteHeader />
              <main className="flex-1">{children}</main>
              <footer className="border-t border-border py-6">
                <div className="mx-auto max-w-5xl px-4 text-sm text-muted-foreground">
                  Backend-agnostic by construction — swap providers with one env var.
                </div>
              </footer>
            </div>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
