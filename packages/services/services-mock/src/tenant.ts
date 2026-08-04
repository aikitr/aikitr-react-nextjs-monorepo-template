import type { TenantService } from '@aikitr/services-core'
import type { Tenant, TenantMember, UUID } from '@aikitr/types'
import { createId } from '@aikitr/utils'

import type { MockStore } from './store'
import { guardAborted, notFound, paginate, unauthenticated, withLatency } from './support'

export function createMockTenantService(store: MockStore, latencyMs: number): TenantService {
  return {
    async getCurrent(context) {
      guardAborted(context)
      const tenantId = context?.tenantId ?? store.session?.tenantId
      return withLatency(tenantId ? (store.tenants.get(tenantId) ?? null) : null, context, latencyMs)
    },

    async getById(id, context) {
      guardAborted(context)
      const tenant = store.tenants.get(id)
      if (!tenant) throw notFound('Tenant')
      return withLatency(tenant, context, latencyMs)
    },

    async getBySlug(slug, context) {
      guardAborted(context)
      const tenant = [...store.tenants.values()].find((item) => item.slug === slug)
      if (!tenant) throw notFound('Tenant')
      return withLatency(tenant, context, latencyMs)
    },

    async list(query = {}, context) {
      guardAborted(context)
      const items = [...store.tenants.values()].filter((tenant) =>
        query.search ? tenant.name.toLowerCase().includes(query.search.toLowerCase()) : true
      )
      return withLatency(paginate(items, query.page, query.pageSize), context, latencyMs)
    },

    async create(input, context) {
      guardAborted(context)
      const owner = store.session?.user
      if (!owner) throw unauthenticated()

      const timestamp = new Date().toISOString()
      const tenant: Tenant = {
        id: createId() as UUID,
        name: input.name,
        slug: input.slug ?? input.name.toLowerCase().replace(/\s+/g, '-'),
        logoUrl: null,
        plan: input.plan ?? 'free',
        status: 'trialing',
        ownerId: owner.id,
        seatsUsed: 1,
        seatsLimit: 3,
        trialEndsAt: new Date(Date.now() + 14 * 86_400_000).toISOString(),
        settings: {
          defaultLocale: 'zh-CN',
          allowPublicSignup: false,
          enforcedAuthProviders: [],
          featureFlags: {},
        },
        createdAt: timestamp,
        updatedAt: timestamp,
      }
      store.tenants.set(tenant.id, tenant)
      return withLatency(tenant, context, latencyMs)
    },

    async update(id, input, context) {
      guardAborted(context)
      const tenant = store.tenants.get(id)
      if (!tenant) throw notFound('Tenant')
      const updated: Tenant = { ...tenant, ...input, updatedAt: new Date().toISOString() }
      store.tenants.set(id, updated)
      return withLatency(updated, context, latencyMs)
    },

    async listMembers(tenantId, context) {
      guardAborted(context)
      const items = store.members.filter((member) => member.tenantId === tenantId)
      return withLatency(paginate(items), context, latencyMs)
    },

    async inviteMember(input, context) {
      guardAborted(context)
      const timestamp = new Date().toISOString()
      const member: TenantMember = {
        id: createId() as UUID,
        tenantId: input.tenantId,
        userId: createId() as UUID,
        role: input.role,
        invitedBy: store.session?.user.id ?? null,
        joinedAt: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      }
      store.members.push(member)
      return withLatency(member, context, latencyMs)
    },

    async removeMember(tenantId, userId, context) {
      guardAborted(context)
      const index = store.members.findIndex(
        (member) => member.tenantId === tenantId && member.userId === userId
      )
      if (index === -1) throw notFound('Tenant member')
      store.members.splice(index, 1)
      await withLatency(undefined, context, latencyMs)
    },

    async switchTenant(tenantId, context) {
      guardAborted(context)
      if (!store.tenants.has(tenantId)) throw notFound('Tenant')
      if (store.session) store.session = { ...store.session, tenantId }
      await withLatency(undefined, context, latencyMs)
    },
  }
}
