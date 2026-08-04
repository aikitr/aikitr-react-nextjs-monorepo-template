import type { NotificationService } from '@aikitr/services-core'
import type { Notification, UUID } from '@aikitr/types'
import { createId } from '@aikitr/utils'

import type { MockStore } from './store'
import { guardAborted, notFound, paginate, withLatency } from './support'

export interface MockNotificationOptions {
  /**
   * When false, `subscribe` becomes a no-op.
   *
   * This mirrors what a provider without push delivery actually does, so an
   * app configured with `disableRealtime` genuinely exercises its polling
   * fallback instead of quietly receiving pushes anyway. A degradation test
   * that still gets live updates proves nothing.
   */
  realtime?: boolean
}

export function createMockNotificationService(
  store: MockStore,
  latencyMs: number,
  options: MockNotificationOptions = {}
): NotificationService {
  const realtime = options.realtime !== false

  return {
    async list(query = {}, context) {
      guardAborted(context)
      let items = [...store.notifications]
      if (query.filters?.unreadOnly) items = items.filter((item) => item.readAt === null)
      if (query.filters?.level?.length) {
        items = items.filter((item) => query.filters?.level?.includes(item.level))
      }
      return withLatency(paginate(items, query.page, query.pageSize), context, latencyMs)
    },

    async getUnreadCount(context) {
      guardAborted(context)
      const count = store.notifications.filter((item) => item.readAt === null).length
      return withLatency(count, context, latencyMs)
    },

    async markAsRead(id, context) {
      guardAborted(context)
      const index = store.notifications.findIndex((item) => item.id === id)
      if (index === -1) throw notFound('Notification')
      const current = store.notifications[index]
      if (current) {
        store.notifications[index] = { ...current, readAt: new Date().toISOString() }
      }
      await withLatency(undefined, context, latencyMs)
    },

    async markAllAsRead(context) {
      guardAborted(context)
      const readAt = new Date().toISOString()
      store.notifications = store.notifications.map((item) => ({ ...item, readAt: item.readAt ?? readAt }))
      await withLatency(undefined, context, latencyMs)
    },

    async send(input, context) {
      guardAborted(context)
      const timestamp = new Date().toISOString()
      for (const recipientId of input.recipientIds) {
        const notification: Notification = {
          id: createId() as UUID,
          recipientId,
          tenantId: store.session?.tenantId ?? null,
          channel: input.channel,
          level: input.level ?? 'info',
          title: input.title,
          body: input.body ?? null,
          actionUrl: input.actionUrl ?? null,
          readAt: null,
          payload: input.payload ?? {},
          createdAt: timestamp,
          updatedAt: timestamp,
        }
        store.notifications.unshift(notification)
        for (const listener of store.listeners) listener(notification)
      }
      await withLatency(undefined, context, latencyMs)
    },

    subscribe(listener) {
      if (!realtime) return () => undefined
      store.listeners.add(listener)
      return () => store.listeners.delete(listener)
    },
  }
}
