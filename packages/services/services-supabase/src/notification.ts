import { mapNotificationRow, TABLES, type NotificationRow } from '@aikitr/database'
import type { NotificationListener, NotificationService } from '@aikitr/services-core'
import { ServiceError } from '@aikitr/services-core'
import type { Notification, Paginated, Unsubscribe } from '@aikitr/types'
import { buildPageInfo } from '@aikitr/utils'

import { SUPABASE_PROVIDER_NAME, type SupabaseProviderConfig, type TypedSupabaseClient } from './client'
import { toServiceError } from './errors'
import { toRange } from './mapping'
import { withSignal } from './queries'

export function createSupabaseNotificationService(
  client: TypedSupabaseClient,
  config: SupabaseProviderConfig
): NotificationService {
  const requireCurrentUserId = async (): Promise<string> => {
    const { data, error } = await client.auth.getUser()
    if (error) throw toServiceError(error, 'auth.getUser')
    if (!data.user) throw ServiceError.unauthenticated(undefined, SUPABASE_PROVIDER_NAME)
    return data.user.id
  }

  const service: NotificationService = {
    async list(query = {}, context): Promise<Paginated<Notification>> {
      const userId = await requireCurrentUserId()
      const { from, to, page, pageSize } = toRange(query.page, query.pageSize)

      let builder = client
        .from(TABLES.notifications)
        .select('*', { count: 'exact' })
        .eq('recipient_id', userId)

      if (query.filters?.unreadOnly) builder = builder.is('read_at', null)
      if (query.filters?.channel?.length) builder = builder.in('channel', query.filters.channel)
      if (query.filters?.level?.length) builder = builder.in('level', query.filters.level)

      const sort = query.sort?.[0]
      builder = builder.order(sort?.field === 'level' ? 'level' : 'created_at', {
        ascending: sort ? sort.direction === 'asc' : false,
      })

      const { data, error, count } = await withSignal(builder.range(from, to), context)
      if (error) throw toServiceError(error, 'notifications.list')

      return {
        items: (data ?? []).map(mapNotificationRow),
        pageInfo: buildPageInfo({ page, pageSize, total: count ?? data?.length ?? 0 }),
      }
    },

    async getUnreadCount(context) {
      const userId = await requireCurrentUserId()

      // `head: true` sends no rows over the wire — only the count header.
      const { count, error } = await withSignal(
        client
          .from(TABLES.notifications)
          .select('id', { count: 'exact', head: true })
          .eq('recipient_id', userId)
          .is('read_at', null),
        context
      )

      if (error) throw toServiceError(error, 'notifications.unreadCount')
      return count ?? 0
    },

    async markAsRead(id, context) {
      const { error } = await withSignal(
        client
          .from(TABLES.notifications)
          .update({ read_at: new Date().toISOString() })
          .eq('id', id)
          .is('read_at', null),
        context
      )
      if (error) throw toServiceError(error, 'notifications.markAsRead')
    },

    async markAllAsRead(context) {
      const userId = await requireCurrentUserId()
      const { error } = await withSignal(
        client
          .from(TABLES.notifications)
          .update({ read_at: new Date().toISOString() })
          .eq('recipient_id', userId)
          .is('read_at', null),
        context
      )
      if (error) throw toServiceError(error, 'notifications.markAllAsRead')
    },

    async send(input) {
      // Fan-out and templating happen server-side; ordinary users are blocked
      // by RLS long before the function runs.
      const { error } = await client.functions.invoke('send-notification', { body: input })
      if (error) throw toServiceError(error, 'functions.send-notification')
    },
  }

  if (!config.disableRealtime) {
    service.subscribe = (listener: NotificationListener): Unsubscribe => {
      const channel = client
        .channel('aikitr:notifications')
        .on<NotificationRow>(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: TABLES.notifications },
          (payload) => {
            listener(mapNotificationRow(payload.new))
          }
        )
        .subscribe()

      return () => {
        void client.removeChannel(channel)
      }
    }
  }

  return service
}
