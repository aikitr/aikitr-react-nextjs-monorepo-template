import type { NotificationListener, NotificationService } from '@aikitr/services-core'
import type { Notification, Paginated, Unsubscribe } from '@aikitr/types'
import { compact } from '@aikitr/utils'

import { requestOptions, toSpringPaging, toSpringSort, type SelfhostedContext } from './client'
import { mapNotificationDTO, mapPage, type NotificationDTO, type SpringPage } from './dto'
import { call } from './errors'

/**
 * Notifications over REST, with Server-Sent Events for the realtime stream.
 *
 * SSE rather than WebSocket on purpose: it survives corporate proxies, needs no
 * extra gateway configuration, and reconnects on its own. The contract only
 * promises "a stream"; how it is delivered is the provider's business.
 */
export function createSelfhostedNotificationService(
  context: SelfhostedContext
): NotificationService {
  const { http, tokens, config } = context

  return {
    async list(query = {}, ctx): Promise<Paginated<Notification>> {
      const paging = toSpringPaging(query.page, query.pageSize)

      const page = await call('notifications.list', () =>
        http.get<SpringPage<NotificationDTO>>('/notifications', {
          ...requestOptions(ctx),
          query: compact({
            page: paging.page,
            size: paging.size,
            sort: toSpringSort(query.sort) ?? 'createdAt,desc',
            unreadOnly: query.filters?.unreadOnly,
            channel: query.filters?.channel,
            level: query.filters?.level,
          }),
        })
      )

      return mapPage(page, mapNotificationDTO)
    },

    async getUnreadCount(ctx) {
      const response = await call('notifications.unreadCount', () =>
        http.get<{ count: number }>('/notifications/unread-count', requestOptions(ctx))
      )
      return response.count
    },

    async markAsRead(id, ctx) {
      await call('notifications.markAsRead', () =>
        http.put<void>(`/notifications/${id}/read`, undefined, requestOptions(ctx))
      )
    },

    async markAllAsRead(ctx) {
      await call('notifications.markAllAsRead', () =>
        http.put<void>('/notifications/read-all', undefined, requestOptions(ctx))
      )
    },

    async send(input, ctx) {
      await call('notifications.send', () =>
        http.post<void>('/notifications', input, { ...requestOptions(ctx), skipRetry: true })
      )
    },

    subscribe(listener: NotificationListener): Unsubscribe {
      if (typeof EventSource === 'undefined') {
        // Server-side rendering: nothing to subscribe to. Returning a no-op
        // beats throwing, because callers legitimately mount on both sides.
        return () => undefined
      }

      const token = tokens.get()?.accessToken
      const base = config.baseUrl.replace(/\/+$/, '')
      const url = `${base}/notifications/stream${token ? `?access_token=${encodeURIComponent(token)}` : ''}`

      const source = new EventSource(url, { withCredentials: true })

      source.addEventListener('notification', (event: MessageEvent<string>) => {
        try {
          const dto = JSON.parse(event.data) as NotificationDTO
          listener(mapNotificationDTO(dto))
        } catch {
          // A malformed frame must never take down the page.
        }
      })

      return () => source.close()
    },
  }
}
