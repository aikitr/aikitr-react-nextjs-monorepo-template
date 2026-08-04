'use client'

import {
  useMarkNotificationRead,
  useNotificationStream,
  useNotifications,
} from '@aikitr/hooks'
import { useServices } from '@aikitr/services/react'
import type { Notification, NotificationLevel } from '@aikitr/types'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  EmptyState,
  ErrorState,
  Label,
  Skeleton,
  Stagger,
  StaggerItem,
  cn,
} from '@aikitr/ui'
import { BellOff, Check } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import * as React from 'react'

import { useUiStore, useUiStoreHydrated } from '~/stores/ui-store'

const LEVEL_VARIANT: Record<NotificationLevel, 'secondary' | 'success' | 'warning' | 'destructive'> =
  {
    info: 'secondary',
    success: 'success',
    warning: 'warning',
    error: 'destructive',
  }

/**
 * Live notification list.
 *
 * The interesting line is `useNotificationStream(capabilities.realtime)`:
 *
 *  - Supabase → subscribes to a Realtime channel, cache updated on push.
 *  - Spring   → the provider implements `subscribe` over SSE.
 *  - Firebase scaffold → `capabilities.realtime` is false, the hook is a no-op,
 *    and the `refetchInterval` below keeps the list fresh instead.
 *
 * One component, three transports, zero conditionals about provider names.
 */
export function NotificationFeed({ limit = 20 }: { limit?: number }) {
  const t = useTranslations('notifications')
  const format = useFormatter()
  const { capabilities } = useServices()

  const hydrated = useUiStoreHydrated()
  const unreadOnly = useUiStore((state) => state.unreadOnly)
  const toggleUnreadOnly = useUiStore((state) => state.toggleUnreadOnly)

  // Before rehydration finishes the persisted preference is unknown; render the
  // server-side default rather than risk a hydration mismatch.
  const effectiveUnreadOnly = hydrated ? unreadOnly : false

  const query = useNotifications({
    page: 1,
    pageSize: limit,
    filters: { unreadOnly: effectiveUnreadOnly },
  })

  useNotificationStream(capabilities.realtime)

  const markRead = useMarkNotificationRead()

  // Polling is the fallback, and only the fallback — enabling both would double
  // the load on providers that already push.
  React.useEffect(() => {
    if (capabilities.realtime) return
    const id = window.setInterval(() => void query.refetch(), 30_000)
    return () => window.clearInterval(id)
  }, [capabilities.realtime, query])

  const items = query.data?.items ?? []

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
        <CardTitle>{t('title')}</CardTitle>
        <div className="flex items-center gap-2">
          <Checkbox
            id="unread-only"
            checked={effectiveUnreadOnly}
            onCheckedChange={() => toggleUnreadOnly()}
          />
          <Label htmlFor="unread-only" className="text-sm font-normal text-muted-foreground">
            {t('unreadOnly')}
          </Label>
        </div>
      </CardHeader>

      <CardContent>
        {query.error ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : query.isPending ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-14 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            className="border-0"
            icon={BellOff}
            title={t('empty.title')}
            description={t('empty.description')}
          />
        ) : (
          // `Stagger` renders a motion.div, so the list semantics are carried
          // by ARIA roles instead of <ul>/<li>. Nesting a div between them
          // would silently break screen-reader list navigation.
          <Stagger role="list" className="divide-y divide-border">
            {items.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                relativeTime={format.relativeTime(new Date(notification.createdAt))}
                levelLabel={t(`level.${notification.level}`)}
                markLabel={t('markRead')}
                onMarkRead={() => markRead.mutate(notification.id)}
                pending={markRead.isPending ? markRead.variables === notification.id : false}
              />
            ))}
          </Stagger>
        )}
      </CardContent>
    </Card>
  )
}

function NotificationRow({
  notification,
  relativeTime,
  levelLabel,
  markLabel,
  onMarkRead,
  pending,
}: {
  notification: Notification
  relativeTime: string
  levelLabel: string
  markLabel: string
  onMarkRead: () => void
  pending: boolean
}) {
  const unread = notification.readAt === null

  return (
    <StaggerItem
      role="listitem"
      className={cn('flex items-start gap-3 py-3', unread && 'font-medium')}
    >
      <Badge variant={LEVEL_VARIANT[notification.level]} className="mt-0.5 shrink-0">
        {levelLabel}
      </Badge>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{notification.title}</p>
        {notification.body ? (
          <p className="truncate text-sm font-normal text-muted-foreground">{notification.body}</p>
        ) : null}
        <p className="text-xs font-normal text-muted-foreground">{relativeTime}</p>
      </div>

      {unread ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={markLabel}
          loading={pending}
          onClick={onMarkRead}
        >
          <Check className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
    </StaggerItem>
  )
}
