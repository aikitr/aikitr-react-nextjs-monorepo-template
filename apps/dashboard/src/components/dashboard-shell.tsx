'use client'

import { useAuth } from '@aikitr/auth'
import { useUnreadNotificationCount } from '@aikitr/hooks'
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  initialsFrom,
} from '@aikitr/ui'
import { Bell } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { RealtimeIndicator } from './realtime-indicator'

export function DashboardShell({ children }: { children: ReactNode }) {
  const t = useTranslations('shell')
  const { user, isAuthenticated } = useAuth()
  const unread = useUnreadNotificationCount()

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <Link href="/" className="font-semibold tracking-tight">
            Aikitr Dashboard
          </Link>

          <RealtimeIndicator />

          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" size="icon" asChild aria-label={t('notifications')}>
              <Link href="/notifications" className="relative">
                <Bell className="size-4" aria-hidden="true" />
                {unread.data && unread.data > 0 ? (
                  <Badge
                    variant="destructive"
                    className="absolute -top-1 -right-1 h-4 min-w-4 justify-center px-1 text-[10px] tabular-nums"
                  >
                    {unread.data > 99 ? '99+' : unread.data}
                  </Badge>
                ) : null}
              </Link>
            </Button>

            {isAuthenticated && user ? (
              <Avatar className="size-8">
                <AvatarFallback>{initialsFrom(user.displayName ?? user.email)}</AvatarFallback>
              </Avatar>
            ) : (
              <Button size="sm" asChild>
                <Link href="/login">{t('signIn')}</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6">{children}</main>
    </div>
  )
}
