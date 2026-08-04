import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { DashboardShell } from '~/components/dashboard-shell'
import { DASHBOARD_LOCALE } from '~/i18n/request'
import { Providers } from './providers'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'Aikitr Dashboard',
    template: '%s · Aikitr Dashboard',
  },
  description: 'Signed-in workspace demonstrating realtime capability detection.',
  robots: { index: false, follow: false },
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const messages = await getMessages()

  return (
    <html lang={DASHBOARD_LOCALE} suppressHydrationWarning>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <NextIntlClientProvider messages={messages}>
          <Providers>
            <DashboardShell>{children}</DashboardShell>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
