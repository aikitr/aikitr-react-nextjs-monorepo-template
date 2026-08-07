import type {
  Notification,
  NotificationListQuery,
  Paginated,
  SendNotificationInput,
  Unsubscribe,
  UUID,
} from '@aikitr/types'

import type { RequestContext } from '../context'

export type NotificationListener = (notification: Notification) => void

export interface NotificationService {
  list: (
    query?: NotificationListQuery,
    context?: RequestContext
  ) => Promise<Paginated<Notification>>

  getUnreadCount: (context?: RequestContext) => Promise<number>

  markAsRead: (id: UUID, context?: RequestContext) => Promise<void>

  markAllAsRead: (context?: RequestContext) => Promise<void>

  /** Admin capability; ordinary users get `FORBIDDEN`. */
  send: (input: SendNotificationInput, context?: RequestContext) => Promise<void>

  /**
   * Optional realtime stream.
   *
   * Marked optional on purpose: not every backend has a push channel, and
   * callers must feature-detect (`provider.capabilities.realtime`) instead of
   * assuming. A provider may implement it with polling.
   */
  subscribe?: (listener: NotificationListener) => Unsubscribe
}
