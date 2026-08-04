import type { BaseEntity, ISODateString, ListQuery, Nullable, UUID } from './common'

export const NOTIFICATION_CHANNELS = ['in_app', 'email', 'sms', 'webhook', 'wechat'] as const
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number]

export const NOTIFICATION_LEVELS = ['info', 'success', 'warning', 'error'] as const
export type NotificationLevel = (typeof NOTIFICATION_LEVELS)[number]

export interface Notification extends BaseEntity {
  recipientId: UUID
  tenantId: Nullable<UUID>
  channel: NotificationChannel
  level: NotificationLevel
  title: string
  body: Nullable<string>
  /** Deep link the user is taken to when clicking the notification. */
  actionUrl: Nullable<string>
  readAt: Nullable<ISODateString>
  payload: Record<string, unknown>
}

export interface SendNotificationInput {
  recipientIds: UUID[]
  channel: NotificationChannel
  level?: NotificationLevel
  title: string
  body?: string
  actionUrl?: string
  /** Template key for channels that render server-side (email/sms). */
  templateKey?: string
  payload?: Record<string, unknown>
}

export type NotificationSortField = 'createdAt' | 'level'

export interface NotificationFilters {
  unreadOnly?: boolean
  channel?: NotificationChannel[]
  level?: NotificationLevel[]
}

export type NotificationListQuery = ListQuery<NotificationSortField, NotificationFilters>
