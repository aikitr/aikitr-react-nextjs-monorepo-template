import type { TenantService } from '@aikitr/services-core'
import type { Paginated, Tenant, TenantMember } from '@aikitr/types'
import { buildPageInfo, compact } from '@aikitr/utils'

import { requestOptions, toSpringPaging, toSpringSort, type SelfhostedContext } from './client'
import {
  mapPage,
  mapTenantDTO,
  mapTenantMemberDTO,
  type SpringPage,
  type TenantDTO,
  type TenantMemberDTO,
} from './dto'
import { call } from './errors'

export function createSelfhostedTenantService(context: SelfhostedContext): TenantService {
  const { http } = context

  return {
    async getCurrent(ctx) {
      const dto = await call('tenants.getCurrent', () =>
        http.get<TenantDTO | null>('/tenants/current', requestOptions(ctx))
      )
      return dto ? mapTenantDTO(dto) : null
    },

    async getById(id, ctx) {
      const dto = await call('tenants.getById', () =>
        http.get<TenantDTO>(`/tenants/${id}`, requestOptions(ctx))
      )
      return mapTenantDTO(dto)
    },

    async getBySlug(slug, ctx) {
      const dto = await call('tenants.getBySlug', () =>
        http.get<TenantDTO>(`/tenants/by-slug/${encodeURIComponent(slug)}`, requestOptions(ctx))
      )
      return mapTenantDTO(dto)
    },

    async list(query = {}, ctx): Promise<Paginated<Tenant>> {
      const paging = toSpringPaging(query.page, query.pageSize)

      const page = await call('tenants.list', () =>
        http.get<SpringPage<TenantDTO>>('/tenants', {
          ...requestOptions(ctx),
          query: compact({
            page: paging.page,
            size: paging.size,
            sort: toSpringSort(query.sort) ?? 'createdAt,desc',
            keyword: query.search,
            plan: query.filters?.plan,
            status: query.filters?.status,
            ownerId: query.filters?.ownerId,
          }),
        })
      )

      return mapPage(page, mapTenantDTO)
    },

    async create(input, ctx) {
      const dto = await call('tenants.create', () =>
        http.post<TenantDTO>('/tenants', compact({ ...input }), {
          ...requestOptions(ctx),
          skipRetry: true,
        })
      )
      return mapTenantDTO(dto)
    },

    async update(id, input, ctx) {
      const dto = await call('tenants.update', () =>
        http.patch<TenantDTO>(`/tenants/${id}`, compact({ ...input }), requestOptions(ctx))
      )
      return mapTenantDTO(dto)
    },

    async listMembers(tenantId, ctx): Promise<Paginated<TenantMember>> {
      const dtos = await call('tenants.listMembers', () =>
        http.get<TenantMemberDTO[]>(`/tenants/${tenantId}/members`, requestOptions(ctx))
      )
      const items = dtos.map(mapTenantMemberDTO)
      return {
        items,
        pageInfo: buildPageInfo({ page: 1, pageSize: items.length || 20, total: items.length }),
      }
    },

    async inviteMember(input, ctx) {
      const dto = await call('tenants.inviteMember', () =>
        http.post<TenantMemberDTO>(
          `/tenants/${input.tenantId}/members`,
          { email: input.email, role: input.role },
          { ...requestOptions(ctx), skipRetry: true }
        )
      )
      return mapTenantMemberDTO(dto)
    },

    async removeMember(tenantId, userId, ctx) {
      await call('tenants.removeMember', () =>
        http.delete<void>(`/tenants/${tenantId}/members/${userId}`, requestOptions(ctx))
      )
    },

    async switchTenant(tenantId, ctx) {
      await call('tenants.switch', () =>
        http.post<void>('/tenants/switch', { tenantId }, requestOptions(ctx))
      )
    },
  }
}
