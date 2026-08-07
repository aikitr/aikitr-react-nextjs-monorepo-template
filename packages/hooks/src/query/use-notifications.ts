'use client'

import { useEffect } from 'react'
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'

import type { ServiceError } from '@aikitr/api-client'
import { useServices } from '@aikitr/auth'
import type { Notification, NotificationListQuery, Paginated, UUID } from '@aikitr/types'

import { queryKeys } from './query-keys'

export function useNotifications(
  query: NotificationListQuery = {}
): UseQueryResult<Paginated<Notification>, ServiceError> {
  const services = useServices()

  return useQuery({
    queryKey: queryKeys.notifications.list(query),
    queryFn: ({ signal }) => services.notification.list(query, { signal }),
    staleTime: 15_000,
  })
}

export function useUnreadNotificationCount(): UseQueryResult<number, ServiceError> {
  const services = useServices()

  return useQuery({
    queryKey: queryKeys.notifications.unreadCount(),
    queryFn: ({ signal }) => services.notification.getUnreadCount({ signal }),
    staleTime: 15_000,
  })
}

export function useMarkNotificationRead(): UseMutationResult<void, ServiceError, UUID> {
  const services = useServices()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: UUID) => services.notification.markAsRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all })
    },
  })
}

/**
 * Live notifications, when the deployment supports them.
 *
 * The Spring gateway streams over Server-Sent Events when the realtime
 * capability is enabled; when it is not, `services.notification.subscribe` is
 * absent and this hook is a no-op. The caller never branches on a backend name
 * — it reads `capabilities.realtime` (or simply calls this hook and lets it
 * decide).
 */
export function useNotificationStream(enabled = true): void {
  const services = useServices()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled || !services.notification.subscribe) return

    const unsubscribe = services.notification.subscribe((notification) => {
      queryClient.setQueryData<number>(queryKeys.notifications.unreadCount(), (count) =>
        notification.readAt ? (count ?? 0) : (count ?? 0) + 1
      )
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.lists() })
    })

    return unsubscribe
  }, [enabled, services, queryClient])
}
