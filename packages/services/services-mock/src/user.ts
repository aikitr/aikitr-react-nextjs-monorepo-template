import type { UserService } from '@aikitr/services-core'
import type { UserProfile, UUID } from '@aikitr/types'
import { createId } from '@aikitr/utils'

import type { MockStore } from './store'
import { guardAborted, notFound, paginate, unauthenticated, withLatency } from './support'

function matchesSearch(profile: UserProfile, search?: string): boolean {
  if (!search) return true
  const needle = search.toLowerCase()
  return (
    profile.email.toLowerCase().includes(needle) ||
    (profile.displayName?.toLowerCase().includes(needle) ?? false)
  )
}

/**
 * The mock store holds `UserProfile` records, so that is its native shape —
 * the same one Supabase surfaces, which is why `mock` is a drop-in stand-in
 * for a Supabase app and *not* for the Spring-backed one.
 */
export function createMockUserService(
  store: MockStore,
  latencyMs: number
): UserService<UserProfile> {
  const requireSession = (): UserProfile => {
    const current = store.session
    if (!current) throw unauthenticated()
    const profile = store.profiles.get(current.user.id)
    if (!profile) throw notFound('User')
    return profile
  }

  return {
    async getProfile(userId, context) {
      guardAborted(context)
      const profile = userId ? store.profiles.get(userId) : requireSession()
      if (!profile) throw notFound('User')
      return withLatency(profile, context, latencyMs)
    },

    async updateProfile(input, context) {
      guardAborted(context)
      const current = requireSession()
      const updated: UserProfile = {
        ...current,
        ...input,
        updatedAt: new Date().toISOString(),
      }
      store.profiles.set(updated.id, updated)

      const account = store.accounts.get(updated.email)
      if (account) account.profile = updated
      if (store.session) store.session = { ...store.session, user: updated }

      return withLatency(updated, context, latencyMs)
    },

    async getById(id, context) {
      guardAborted(context)
      const profile = store.profiles.get(id)
      if (!profile) throw notFound('User')
      return withLatency(profile, context, latencyMs)
    },

    async list(query = {}, context) {
      guardAborted(context)
      let items = [...store.profiles.values()].filter((profile) =>
        matchesSearch(profile, query.search)
      )

      const statuses = query.filters?.status
      if (statuses?.length) {
        items = items.filter((profile) => statuses.includes(profile.status))
      }

      const sort = query.sort?.[0]
      if (sort) {
        const direction = sort.direction === 'desc' ? -1 : 1
        items.sort((a, b) => String(a[sort.field] ?? '').localeCompare(String(b[sort.field] ?? '')) * direction)
      }

      return withLatency(
        paginate<UserProfile>(items, query.page, query.pageSize),
        context,
        latencyMs
      )
    },

    async create(input, context) {
      guardAborted(context)
      const timestamp = new Date().toISOString()
      const profile: UserProfile = {
        id: createId() as UUID,
        email: input.email.toLowerCase(),
        emailVerified: false,
        displayName: input.displayName ?? input.email.split('@')[0] ?? 'User',
        avatarUrl: null,
        phone: null,
        status: input.sendInvitation ? 'invited' : 'active',
        currentTenantId: input.tenantId ?? null,
        lastSignInAt: null,
        locale: null,
        metadata: {},
        bio: null,
        jobTitle: null,
        company: null,
        timezone: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      }
      store.profiles.set(profile.id, profile)
      store.accounts.set(profile.email, {
        password: input.password ?? 'demo-password',
        profile,
      })
      return withLatency(profile, context, latencyMs)
    },

    async remove(id, context) {
      guardAborted(context)
      const profile = store.profiles.get(id)
      if (!profile) throw notFound('User')
      // Soft delete, matching the documented contract.
      store.profiles.set(id, { ...profile, status: 'deleted', updatedAt: new Date().toISOString() })
      await withLatency(undefined, context, latencyMs)
    },
  }
}
