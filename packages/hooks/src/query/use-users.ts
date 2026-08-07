'use client'

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'

import type { ServiceError } from '@aikitr/api-client'
import { useServices } from '@aikitr/auth'
import type {
  CreateUserInput,
  Paginated,
  UpdateProfileInput,
  UserListQuery,
  UserProfile,
  UUID,
} from '@aikitr/types'

import { queryKeys } from './query-keys'

/**
 * ## Why every signature below says `UserProfile`
 *
 * `UserProfile` is the *domain* model owned by `@aikitr/types` — not a wire
 * shape. The Spring adapter maps `UserDTO` to it inside
 * `@aikitr/api-client/spring` (`mapUserDTO`), so nothing above the adapter ever
 * sees a DTO field name, a snake_case key, or a nullable-vs-absent quirk of the
 * gateway.
 *
 * That boundary is why these hooks need no generics: there is exactly one user
 * shape in the application, and it is stable even if the gateway's payload
 * changes — only `mapUserDTO` would move.
 *
 * Note also what is *not* here: no fetch, no base URL, no endpoint strings.
 * The hook only knows `services.user`.
 */
export function useUsers(
  query: UserListQuery = {}
): UseQueryResult<Paginated<UserProfile>, ServiceError> {
  const services = useServices()

  return useQuery({
    queryKey: queryKeys.users.list(query),
    queryFn: ({ signal }) => services.user.list(query, { signal }),
    staleTime: 30_000,
  })
}

export function useUser(id: UUID | undefined): UseQueryResult<UserProfile, ServiceError> {
  const services = useServices()

  return useQuery({
    queryKey: queryKeys.users.detail(id ?? ''),
    queryFn: ({ signal }) => services.user.getById(id as UUID, { signal }),
    enabled: Boolean(id),
  })
}

export function useProfile(userId?: UUID): UseQueryResult<UserProfile, ServiceError> {
  const services = useServices()

  return useQuery({
    queryKey: queryKeys.users.profile(userId),
    queryFn: ({ signal }) => services.user.getProfile(userId, { signal }),
  })
}

export function useUpdateProfile(): UseMutationResult<
  UserProfile,
  ServiceError,
  UpdateProfileInput
> {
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
export function useCreateUser(): UseMutationResult<UserProfile, ServiceError, CreateUserInput> {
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
