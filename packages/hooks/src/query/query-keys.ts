import type {
  InvoiceListQuery,
  NotificationListQuery,
  OrderListQuery,
  TenantListQuery,
  UserListQuery,
  UUID,
} from '@aikitr/types'

/**
 * Centralised query key factory.
 *
 * Scattered string arrays are how cache invalidation quietly breaks. Everything
 * derives from one tree, so `invalidateQueries({ queryKey: queryKeys.users.all })`
 * provably covers every user query.
 */
export const queryKeys = {
  auth: {
    all: ['auth'] as const,
    session: () => [...queryKeys.auth.all, 'session'] as const,
    currentUser: () => [...queryKeys.auth.all, 'current-user'] as const,
  },
  users: {
    all: ['users'] as const,
    lists: () => [...queryKeys.users.all, 'list'] as const,
    list: (query: UserListQuery) => [...queryKeys.users.lists(), query] as const,
    details: () => [...queryKeys.users.all, 'detail'] as const,
    detail: (id: UUID) => [...queryKeys.users.details(), id] as const,
    profile: (id?: UUID) => [...queryKeys.users.all, 'profile', id ?? 'me'] as const,
  },
  tenants: {
    all: ['tenants'] as const,
    lists: () => [...queryKeys.tenants.all, 'list'] as const,
    list: (query: TenantListQuery) => [...queryKeys.tenants.lists(), query] as const,
    detail: (id: UUID) => [...queryKeys.tenants.all, 'detail', id] as const,
    members: (id: UUID) => [...queryKeys.tenants.all, 'members', id] as const,
    current: () => [...queryKeys.tenants.all, 'current'] as const,
  },
  orders: {
    all: ['orders'] as const,
    lists: () => [...queryKeys.orders.all, 'list'] as const,
    list: (query: OrderListQuery) => [...queryKeys.orders.lists(), query] as const,
    detail: (id: UUID) => [...queryKeys.orders.all, 'detail', id] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    lists: () => [...queryKeys.notifications.all, 'list'] as const,
    list: (query: NotificationListQuery) => [...queryKeys.notifications.lists(), query] as const,
    unreadCount: () => [...queryKeys.notifications.all, 'unread-count'] as const,
  },
  storage: {
    all: ['storage'] as const,
    list: (bucket: string, prefix?: string) =>
      [...queryKeys.storage.all, 'list', bucket, prefix ?? ''] as const,
  },
  payment: {
    all: ['payment'] as const,
    plans: () => [...queryKeys.payment.all, 'plans'] as const,
    subscription: (tenantId: UUID) =>
      [...queryKeys.payment.all, 'subscription', tenantId] as const,
    invoices: (query: InvoiceListQuery) => [...queryKeys.payment.all, 'invoices', query] as const,
  },
} as const

export type QueryKeys = typeof queryKeys
