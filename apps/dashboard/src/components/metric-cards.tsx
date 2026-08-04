'use client'

import { useNotifications, useUnreadNotificationCount, useUsers } from '@aikitr/hooks'
import { useServices } from '@aikitr/services/react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Skeleton,
  Stagger,
  StaggerItem,
} from '@aikitr/ui'
import { useFormatter, useTranslations } from 'next-intl'

/**
 * Headline numbers.
 *
 * Every figure comes from a `services.*` call through a query hook — there is
 * no `/api/metrics` endpoint to keep in sync, and switching provider changes
 * nothing here. `pageInfo.total` is the contract's answer to "how many are
 * there", which is why the query asks for `pageSize: 1`: we want the count,
 * not the rows.
 */
export function MetricCards() {
  const t = useTranslations('metrics')
  const format = useFormatter()
  const { capabilities } = useServices()

  const users = useUsers({ page: 1, pageSize: 1 })
  const unread = useUnreadNotificationCount()
  const recent = useNotifications({ page: 1, pageSize: 1, filters: { unreadOnly: false } })

  const cards = [
    {
      key: 'users',
      value: users.data?.pageInfo.total,
      isLoading: users.isPending,
      error: users.error,
    },
    {
      key: 'unread',
      value: unread.data,
      isLoading: unread.isPending,
      error: unread.error,
    },
    {
      key: 'notifications',
      value: recent.data?.pageInfo.total,
      isLoading: recent.isPending,
      error: recent.error,
    },
  ] as const

  return (
    <Stagger className="grid gap-4 sm:grid-cols-3">
      {cards.map(({ key, value, isLoading, error }) => (
        <StaggerItem key={key}>
          <Card className="h-full">
            <CardHeader className="pb-2">
              <CardDescription>{t(`${key}.label`)}</CardDescription>
              <CardTitle className="text-3xl tabular-nums">
                {error ? (
                  '—'
                ) : isLoading ? (
                  <Skeleton className="h-9 w-20" />
                ) : (
                  format.number(value ?? 0)
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {error ? (
                // Inline, quiet failure: one dead metric must not take the
                // whole dashboard down with it.
                <ErrorState error={error} className="border-0 p-0 text-left" />
              ) : (
                t(`${key}.hint`, {
                  mode: capabilities.realtime ? t('mode.live') : t('mode.polled'),
                })
              )}
            </CardContent>
          </Card>
        </StaggerItem>
      ))}
    </Stagger>
  )
}
