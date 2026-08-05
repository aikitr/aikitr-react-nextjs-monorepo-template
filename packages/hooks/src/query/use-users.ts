'use client'

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'

import { useServices } from '@aikitr/services/react'
import type { AppUser, ServiceError } from '@aikitr/services-core'
import type {
  CreateUserInput,
  Paginated,
  UpdateProfileInput,
  UserListQuery,
  UUID,
} from '@aikitr/types'

import { queryKeys } from './query-keys'

/**
 * ## Why every signature below says `AppUser`
 *
 * These hooks are compiled once and imported by three apps running on three
 * backends. They cannot name `UserProfile` (that is Supabase's shape) or
 * `UserDTO` (Spring's) without picking a winner, and making each hook generic
 * would put a type argument on hundreds of call sites for a decision each app
 * makes once.
 *
 * `AppUser` resolves to whatever the *consuming app* registered — see
 * `AppUserRegistry` in `@aikitr/services-core`. In `apps/portal` these return
 * `UserProfile`; in `apps/admin`, `UserDTO`. Same source, no casts, and the
 * compiler still refuses `user.bio` in the app whose backend has no `bio`.
 *
 * Note also what is *not* here: no fetch, no Supabase, no endpoint strings.
 * The hook only knows `services.user`.
 */
export function useUsers(
  query: UserListQuery = {}
): UseQueryResult<Paginated<AppUser>, ServiceError> {
  const services = useServices()

  return useQuery({
    queryKey: queryKeys.users.list(query),
    queryFn: ({ signal }) => services.user.list(query, { signal }),
    staleTime: 30_000,
  })
}

export function useUser(id: UUID | undefined): UseQueryResult<AppUser, ServiceError> {
  const services = useServices()

  return useQuery({
    queryKey: queryKeys.users.detail(id ?? ''),
    queryFn: ({ signal }) => services.user.getById(id as UUID, { signal }),
    enabled: Boolean(id),
  })
}

export function useProfile(userId?: UUID): UseQueryResult<AppUser, ServiceError> {
  const services = useServices()

  return useQuery({
    queryKey: queryKeys.users.profile(userId),
    queryFn: ({ signal }) => services.user.getProfile(userId, { signal }),
  })
}

export function useUpdateProfile(): UseMutationResult<AppUser, ServiceError, UpdateProfileInput> {
  const services = useServices()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: UpdateProfileInput) => services.user.updateProfile(input),
    onSuccess: (updated) => {
      // Seed the cache with the fresh entity, then let lists refetch lazily.
      queryClient.setQueryData(queryKeys.users.profile(updated.id), updated)
      queryClient.setQueryData(queryKeys.users.profile(undefined), updated)
      void queryClient.invalidateQueries({ queryKey: queryKeys.users.lists() })
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.currentUser() })
    },
  })
}

/**
 * Create a user.
 *
 * No optimistic insert on purpose: the server owns the id, the invitation state
 * and any tenant-side effects, so guessing the row would only produce a flicker
 * followed by a correction. Invalidate and let the list refetch.
 */
export function useCreateUser(): UseMutationResult<AppUser, ServiceError, CreateUserInput> {
  const services = useServices()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: CreateUserInput) => services.user.create(input),
    onSuccess: (created) => {
      queryClient.setQueryData(queryKeys.users.detail(created.id), created)
      void queryClient.invalidateQueries({ queryKey: queryKeys.users.lists() })
    },
  })
}

export function useDeleteUser(): UseMutationResult<void, ServiceError, UUID> {
  const services = useServices()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: UUID) => services.user.remove(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.users.detail(id) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.users.lists() })
    },
  })
}
