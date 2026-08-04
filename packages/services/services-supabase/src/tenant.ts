import {
  mapTenantMemberRow,
  mapTenantRow,
  TABLES,
  type TenantMemberRow,
  type TenantRow,
} from '@aikitr/database'
import type { TenantService } from '@aikitr/services-core'
import { ServiceError } from '@aikitr/services-core'
import type { Paginated, Tenant, TenantMember, TenantSortField } from '@aikitr/types'
import { buildPageInfo, slugify } from '@aikitr/utils'

import { SUPABASE_PROVIDER_NAME, type TypedSupabaseClient } from './client'
import { toServiceError } from './errors'
import { toRange } from './mapping'
import { withSignal } from './queries'

const SORT_COLUMNS: Record<TenantSortField, keyof TenantRow> = {
  createdAt: 'created_at',
  name: 'name',
  plan: 'plan',
  seatsUsed: 'seats_used',
}

export function createSupabaseTenantService(client: TypedSupabaseClient): TenantService {
  const requireCurrentUserId = async (): Promise<string> => {
    const { data, error } = await client.auth.getUser()
    if (error) throw toServiceError(error, 'auth.getUser')
    if (!data.user) throw ServiceError.unauthenticated(undefined, SUPABASE_PROVIDER_NAME)
    return data.user.id
  }

  return {
    async getCurrent(context) {
      const userId = await requireCurrentUserId()

      const { data: profile, error: profileError } = await withSignal(
        client.from(TABLES.profiles).select('current_tenant_id').eq('id', userId),
        context
      ).maybeSingle()
      if (profileError) throw toServiceError(profileError, 'profiles.currentTenant')

      const tenantId = context?.tenantId ?? profile?.current_tenant_id
      if (!tenantId) return null

      const { data, error } = await withSignal(
        client.from(TABLES.tenants).select('*').eq('id', tenantId),
        context
      ).maybeSingle()
      if (error) throw toServiceError(error, 'tenants.getCurrent')
      return data ? mapTenantRow(data) : null
    },

    async getById(id, context) {
      const { data, error } = await withSignal(
        client.from(TABLES.tenants).select('*').eq('id', id),
        context
      ).maybeSingle()
      if (error) throw toServiceError(error, 'tenants.getById')
      if (!data) throw ServiceError.notFound('Tenant', SUPABASE_PROVIDER_NAME)
      return mapTenantRow(data)
    },

    async getBySlug(slug, context) {
      const { data, error } = await withSignal(
        client.from(TABLES.tenants).select('*').eq('slug', slug),
        context
      ).maybeSingle()
      if (error) throw toServiceError(error, 'tenants.getBySlug')
      if (!data) throw ServiceError.notFound('Tenant', SUPABASE_PROVIDER_NAME)
      return mapTenantRow(data)
    },

    async list(query = {}, context): Promise<Paginated<Tenant>> {
      const { from, to, page, pageSize } = toRange(query.page, query.pageSize)

      // RLS in `sql/0002_rls.sql` already restricts this to the caller's
      // tenants; the query stays deliberately naive on the client.
      let builder = client.from(TABLES.tenants).select('*', { count: 'exact' })

      if (query.search) {
        const needle = `%${query.search.replace(/[%_]/g, '\\$&')}%`
        builder = builder.or(`name.ilike.${needle},slug.ilike.${needle}`)
      }
      if (query.filters?.plan?.length) builder = builder.in('plan', query.filters.plan)
      if (query.filters?.status?.length) builder = builder.in('status', query.filters.status)
      if (query.filters?.ownerId) builder = builder.eq('owner_id', query.filters.ownerId)

      const sort = query.sort?.[0]
      builder = builder.order(sort ? SORT_COLUMNS[sort.field] : 'created_at', {
        ascending: sort ? sort.direction === 'asc' : false,
      })

      const { data, error, count } = await withSignal(builder.range(from, to), context)
      if (error) throw toServiceError(error, 'tenants.list')

      return {
        items: (data ?? []).map(mapTenantRow),
        pageInfo: buildPageInfo({ page, pageSize, total: count ?? data?.length ?? 0 }),
      }
    },

    async create(input, context) {
      const ownerId = await requireCurrentUserId()

      const { data, error } = await withSignal(
        client
          .from(TABLES.tenants)
          .insert({
            name: input.name,
            slug: input.slug ?? slugify(input.name),
            plan: input.plan ?? 'free',
            status: 'active',
            owner_id: ownerId,
            seats_used: 1,
            seats_limit: null,
            logo_url: null,
            trial_ends_at: null,
            settings: { defaultLocale: 'zh-CN', allowPublicSignup: false, featureFlags: {} },
          }),
        context
      ).select('*').single()

      if (error) throw toServiceError(error, 'tenants.create')

      // Owner membership is created by the `on_tenant_created` trigger
      // (sql/0001_init.sql) so that it cannot be skipped by any client.
      return mapTenantRow(data)
    },

    async update(id, input, context) {
      const patch: Partial<TenantRow> = {}
      if (input.name !== undefined) patch.name = input.name
      if (input.slug !== undefined) patch.slug = input.slug
      if (input.plan !== undefined) patch.plan = input.plan

      const { data, error } = await withSignal(
        client.from(TABLES.tenants).update(patch).eq('id', id),
        context
      ).select('*').single()
      if (error) throw toServiceError(error, 'tenants.update')
      return mapTenantRow(data)
    },

    async listMembers(tenantId, context): Promise<Paginated<TenantMember>> {
      const { data, error, count } = await withSignal(
        client
          .from(TABLES.tenantMembers)
          .select('*', { count: 'exact' })
          .eq('tenant_id', tenantId)
          .order('created_at', { ascending: true }),
        context
      )
      if (error) throw toServiceError(error, 'tenantMembers.list')

      const items = (data ?? []).map(mapTenantMemberRow)
      return {
        items,
        pageInfo: buildPageInfo({ page: 1, pageSize: items.length || 20, total: count ?? items.length }),
      }
    },

    async inviteMember(input) {
      // Inviting requires creating an auth user for an address that may not
      // exist yet — privileged work, so it lives behind an Edge Function.
      const { data, error } = await client.functions.invoke<TenantMemberRow>('invite-member', {
        body: input,
      })
      if (error) throw toServiceError(error, 'functions.invite-member')
      if (!data) {
        throw new ServiceError({
          code: 'PROVIDER_UNAVAILABLE',
          message: 'The invite-member function returned no data.',
          provider: SUPABASE_PROVIDER_NAME,
        })
      }
      return mapTenantMemberRow(data)
    },

    async removeMember(tenantId, userId, context) {
      const { error } = await withSignal(
        client
          .from(TABLES.tenantMembers)
          .delete()
          .eq('tenant_id', tenantId)
          .eq('user_id', userId),
        context
      )
      if (error) throw toServiceError(error, 'tenantMembers.remove')
    },

    async switchTenant(tenantId, context) {
      const userId = await requireCurrentUserId()

      // Membership is verified by RLS: a user who is not a member cannot
      // update their own `current_tenant_id` to that tenant.
      const { error } = await withSignal(
        client.from(TABLES.profiles).update({ current_tenant_id: tenantId }).eq('id', userId),
        context
      )
      if (error) throw toServiceError(error, 'profiles.switchTenant')
    },
  }
}
