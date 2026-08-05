import { mapProfileRow, TABLES, toProfileUpdate, type ProfileRow } from '@aikitr/database'
import type { UserService } from '@aikitr/services-core'
import { ServiceError } from '@aikitr/services-core'
import type { Paginated, UserProfile, UserSortField } from '@aikitr/types'
import { buildPageInfo } from '@aikitr/utils'

import { SUPABASE_PROVIDER_NAME, type TypedSupabaseClient } from './client'
import { toServiceError } from './errors'
import { toRange } from './mapping'
import { fetchProfileRow, withSignal } from './queries'

/** Domain sort fields → physical columns. The UI never sees a column name. */
const SORT_COLUMNS: Record<UserSortField, keyof ProfileRow> = {
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  email: 'email',
  displayName: 'display_name',
  lastSignInAt: 'last_sign_in_at',
}

export function createSupabaseUserService(
  client: TypedSupabaseClient
): UserService<UserProfile> {
  const requireCurrentUserId = async (): Promise<string> => {
    const { data, error } = await client.auth.getUser()
    if (error) throw toServiceError(error, 'auth.getUser')
    if (!data.user) throw ServiceError.unauthenticated(undefined, SUPABASE_PROVIDER_NAME)
    return data.user.id
  }

  return {
    async getProfile(userId, context) {
      const id = userId ?? (await requireCurrentUserId())
      const row = await fetchProfileRow(client, id, context)
      if (!row) throw ServiceError.notFound('User profile', SUPABASE_PROVIDER_NAME)
      return mapProfileRow(row)
    },

    async updateProfile(input, context) {
      const id = await requireCurrentUserId()
      const patch = toProfileUpdate(input)

      if (Object.keys(patch).length === 0) {
        // Nothing to write — return the current state rather than a no-op UPDATE.
        const current = await fetchProfileRow(client, id, context)
        if (!current) throw ServiceError.notFound('User profile', SUPABASE_PROVIDER_NAME)
        return mapProfileRow(current)
      }

      const { data, error } = await withSignal(
        client.from(TABLES.profiles).update(patch).eq('id', id),
        context
      ).select('*').single()

      if (error) throw toServiceError(error, 'profiles.update')
      return mapProfileRow(data)
    },

    async getById(id, context) {
      const row = await fetchProfileRow(client, id, context)
      if (!row) throw ServiceError.notFound('User', SUPABASE_PROVIDER_NAME)
      return mapProfileRow(row)
    },

    async list(query = {}, context): Promise<Paginated<UserProfile>> {
      const { from, to, page, pageSize } = toRange(query.page, query.pageSize)

      // `count: 'exact'` costs a second planner pass but the admin table needs
      // a real total. Swap to 'planned' if the table grows past a few million.
      let builder = client.from(TABLES.profiles).select('*', { count: 'exact' })

      if (query.search) {
        const needle = `%${query.search.replace(/[%_]/g, '\\$&')}%`
        builder = builder.or(`email.ilike.${needle},display_name.ilike.${needle}`)
      }

      const filters = query.filters
      if (filters?.status?.length) builder = builder.in('status', filters.status)
      if (filters?.tenantId) builder = builder.eq('current_tenant_id', filters.tenantId)
      if (filters?.emailVerified !== undefined) {
        builder = builder.eq('email_verified', filters.emailVerified)
      }
      if (filters?.createdAfter) builder = builder.gte('created_at', filters.createdAfter)
      if (filters?.createdBefore) builder = builder.lte('created_at', filters.createdBefore)

      const sort = query.sort?.[0]
      builder = builder.order(sort ? SORT_COLUMNS[sort.field] : 'created_at', {
        ascending: sort ? sort.direction === 'asc' : false,
        nullsFirst: false,
      })

      const { data, error, count } = await withSignal(builder.range(from, to), context)
      if (error) throw toServiceError(error, 'profiles.list')

      return {
        items: (data ?? []).map(mapProfileRow),
        pageInfo: buildPageInfo({ page, pageSize, total: count ?? data?.length ?? 0 }),
      }
    },

    async create(input, context) {
      // Creating an auth user requires the service-role key, which must never
      // exist in a browser bundle. The privileged work therefore lives in an
      // Edge Function; the client only asks for it.
      // See: supabase/functions/admin-create-user
      const { data, error } = await client.functions.invoke<ProfileRow>('admin-create-user', {
        body: {
          email: input.email,
          displayName: input.displayName,
          password: input.password,
          tenantId: input.tenantId,
          roleIds: input.roleIds,
          sendInvitation: input.sendInvitation ?? true,
        },
      })

      if (error) throw toServiceError(error, 'functions.admin-create-user')
      if (!data) {
        throw new ServiceError({
          code: 'PROVIDER_UNAVAILABLE',
          message: 'The admin-create-user function returned no data.',
          provider: SUPABASE_PROVIDER_NAME,
        })
      }

      void context
      return mapProfileRow(data)
    },

    async remove(id, context) {
      // Soft delete, as documented on the interface. The auth record is
      // disabled asynchronously by a database trigger.
      const { error } = await withSignal(
        client.from(TABLES.profiles).update({ status: 'deleted' }).eq('id', id),
        context
      )
      if (error) throw toServiceError(error, 'profiles.softDelete')
    },
  }
}
