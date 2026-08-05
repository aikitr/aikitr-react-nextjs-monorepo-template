import type { UserService } from '@aikitr/services-core'
import type { Paginated } from '@aikitr/types'
import { compact } from '@aikitr/utils'

import { requestOptions, toSpringPaging, toSpringSort, type SelfhostedContext } from './client'
import { mapPage, type SpringPage, type UserDTO } from './dto'
import { call } from './errors'

/**
 * `GET /users`, `PATCH /users/me`, … — a boring REST resource.
 *
 * The value of this file is not the endpoints; it is that `UserListQuery`
 * (pages, sorts, filters) is translated into Spring's own conventions
 * (zero-based `page`, `sort=field,dir`) in exactly one place.
 *
 * `TUser` is `UserDTO` — Spring's native wire user is surfaced as-is; the app
 * consumes it directly rather than a flattened shared `User`.
 */
export function createSelfhostedUserService(context: SelfhostedContext): UserService<UserDTO> {
  const { http } = context

  return {
    async getProfile(userId, ctx) {
      const path = userId ? `/users/${userId}/profile` : '/users/me/profile'
      return call('users.getProfile', () => http.get<UserDTO>(path, requestOptions(ctx)))
    },

    async updateProfile(input, ctx) {
      return call('users.updateProfile', () =>
        http.patch<UserDTO>('/users/me/profile', compact({ ...input }), requestOptions(ctx))
      )
    },

    async getById(id, ctx) {
      return call('users.getById', () => http.get<UserDTO>(`/users/${id}`, requestOptions(ctx)))
    },

    async list(query = {}, ctx): Promise<Paginated<UserDTO>> {
      const paging = toSpringPaging(query.page, query.pageSize)
      const filters = query.filters

      const page = await call('users.list', () =>
        http.get<SpringPage<UserDTO>>('/users', {
          ...requestOptions(ctx),
          query: compact({
            page: paging.page,
            size: paging.size,
            sort: toSpringSort(query.sort) ?? 'createdAt,desc',
            keyword: query.search,
            status: filters?.status,
            tenantId: filters?.tenantId,
            roleId: filters?.roleId,
            emailVerified: filters?.emailVerified,
            createdAfter: filters?.createdAfter,
            createdBefore: filters?.createdBefore,
          }),
        })
      )

      return mapPage(page, (dto) => dto)
    },

    async create(input, ctx) {
      return call('users.create', () =>
        http.post<UserDTO>('/users', compact({ ...input }), {
          ...requestOptions(ctx),
          // Creating a user is not idempotent — never let the retry layer
          // replay it. The header lets the server deduplicate if it wants to.
          skipRetry: true,
          headers: ctx?.idempotencyKey ? { 'Idempotency-Key': ctx.idempotencyKey } : undefined,
        })
      )
    },

    async remove(id, ctx) {
      await call('users.remove', () => http.delete<void>(`/users/${id}`, requestOptions(ctx)))
    },
  }
}
