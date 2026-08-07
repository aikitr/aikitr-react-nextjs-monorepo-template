import type { Paginated, UserProfile } from '@aikitr/types'
import { compact } from '@aikitr/utils'

import type { UserService } from '../contracts'

import { requestOptions, toSpringPaging, toSpringSort, type SpringContext } from './client'
import { mapPage, mapUserDTO, type SpringPage, type UserDTO } from './dto'
import { call } from './errors'

/**
 * `GET /users`, `PATCH /users/me`, … — a boring REST resource.
 *
 * The value of this file is not the endpoints; it is that two backend
 * conventions are translated in exactly one place: `UserListQuery` becomes
 * Spring's zero-based `page` + `sort=field,dir`, and every `UserDTO` on the
 * way back becomes a domain `UserProfile`. Nothing above this file knows that
 * the server calls the extras bag `attributes`.
 */
export function createSpringUserService(context: SpringContext): UserService {
  const { http } = context

  return {
    async getProfile(userId, ctx) {
      const path = userId ? `/users/${userId}/profile` : '/users/me/profile'
      const dto = await call('users.getProfile', () => http.get<UserDTO>(path, requestOptions(ctx)))
      return mapUserDTO(dto)
    },

    async updateProfile(input, ctx) {
      const dto = await call('users.updateProfile', () =>
        http.patch<UserDTO>('/users/me/profile', compact({ ...input }), requestOptions(ctx))
      )
      return mapUserDTO(dto)
    },

    async getById(id, ctx) {
      const dto = await call('users.getById', () =>
        http.get<UserDTO>(`/users/${id}`, requestOptions(ctx))
      )
      return mapUserDTO(dto)
    },

    async list(query = {}, ctx): Promise<Paginated<UserProfile>> {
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

      return mapPage(page, mapUserDTO)
    },

    async create(input, ctx) {
      const dto = await call('users.create', () =>
        http.post<UserDTO>('/users', compact({ ...input }), {
          ...requestOptions(ctx),
          // Creating a user is not idempotent — never let the retry layer
          // replay it. The header lets the server deduplicate if it wants to.
          skipRetry: true,
          headers: ctx?.idempotencyKey ? { 'Idempotency-Key': ctx.idempotencyKey } : undefined,
        })
      )
      return mapUserDTO(dto)
    },

    async remove(id, ctx) {
      await call('users.remove', () => http.delete<void>(`/users/${id}`, requestOptions(ctx)))
    },
  }
}
