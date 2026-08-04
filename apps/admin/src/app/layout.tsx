import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { AdminShell } from '~/components/admin-shell'
import { ADMIN_LOCALE } from '~/i18n/request'
import { Providers } from './providers'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'Aikitr Admin',
    template: '%s · Aikitr Admin',
  },
  description: 'Back-office running on the self-hosted service provider.',
  // Internal tool: keep it out of search indexes even if it ever leaks a URL.
  robots: { index: false, follow: false },
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const messages = await getMessages()

  return (
    <html lang={ADMIN_LOCALE} suppressHydrationWarning>
      <body className="min-h-dvh bg-muted/30 font-sans text-foreground antialiased">
        <NextIntlClientProvider messages={messages}>
          <Providers>
            <AdminShell>{children}</AdminShell>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
