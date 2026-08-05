import type { User } from '@aikitr/types'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { isServiceError, type ServiceError } from '../errors'
import type { ServiceProvider } from '../provider'

/**
 * The **entire** shape this contract assumes about a provider's user type.
 *
 * Deliberately three fields, not thirty. The contract's job is to prove that
 * an *identity capability* behaves the same everywhere — "logging in yields
 * the account you asked for, and it is stable enough to correlate" — not to
 * impose a shared domain model. A Spring `UserDTO`, a Supabase user and a
 * Firebase record disagree about almost everything else (`attributes` vs
 * `metadata`, `jobTitle` vs nothing at all) and they are *allowed* to.
 *
 * Widening this interface is how a capability contract quietly turns into the
 * unified `BaseUser` we spent Phase 3 removing. Resist it: if a new assertion
 * needs a fourth field, it probably belongs in that provider's own test file.
 */
export interface ContractUser {
  readonly id: string
  readonly email: string
  readonly createdAt: string
}

export interface ProviderContractSetup<TUser extends ContractUser = User> {
  /** Build a fresh provider instance. Called once per suite. */
  createProvider: () => ServiceProvider<TUser> | Promise<ServiceProvider<TUser>>
  /** Credentials of a user that exists in the fixture/backend. */
  knownUser: { email: string; password: string }
  /** Skip groups a provider legitimately cannot satisfy (e.g. no payments yet). */
  skip?: Array<'auth' | 'user' | 'tenant' | 'storage' | 'notification' | 'payment'>
}

/**
 * The shared contract every provider must satisfy.
 *
 * This is the safety net behind "swap Supabase for Spring and nothing breaks".
 * A new provider adds one test file:
 *
 * ```ts
 * describeProviderContract('firebase', {
 *   createProvider: () => createFirebaseServices(config),
 *   knownUser: { email: 'demo@aikitr.dev', password: 'demo-password' },
 * })
 * ```
 *
 * `TUser` is inferred from `createProvider`, so a provider that returns its
 * backend-native user (`createSelfhostedServices` → `ServiceProvider<UserDTO>`)
 * is checked against the contract *as itself*, with no mapping step in between.
 */
export function describeProviderContract<TUser extends ContractUser = User>(
  name: string,
  setup: ProviderContractSetup<TUser>
): void {
  const skip = new Set(setup.skip ?? [])

  describe(`service provider contract: ${name}`, () => {
    let provider: ServiceProvider<TUser>

    beforeAll(async () => {
      provider = await setup.createProvider()
    })

    afterAll(async () => {
      await provider.dispose?.()
    })

    describe('shape', () => {
      it('exposes every capability namespace', () => {
        expect(provider.name).toBeTruthy()
        for (const key of [
          'auth',
          'user',
          'tenant',
          'storage',
          'notification',
          'payment',
        ] as const) {
          expect(provider[key], `missing "${key}" service`).toBeDefined()
        }
      })

      it('declares its capabilities honestly', () => {
        const { capabilities } = provider
        expect(typeof capabilities.realtime).toBe('boolean')
        expect(typeof capabilities.fileUpload).toBe('boolean')
        expect(typeof capabilities.multiTenancy).toBe('boolean')
        expect(Array.isArray(capabilities.oauthProviders)).toBe(true)

        // A provider claiming realtime must actually implement subscribe().
        if (capabilities.realtime) {
          expect(typeof provider.notification.subscribe).toBe('function')
        }
        if (capabilities.hostedBillingPortal) {
          expect(typeof provider.payment.createBillingPortalUrl).toBe('function')
        }
      })
    })

    describe.skipIf(skip.has('auth'))('auth', () => {
      it('returns null instead of throwing when signed out', async () => {
        await provider.auth.logout()
        await expect(provider.auth.getCurrentUser()).resolves.toBeNull()
        await expect(provider.auth.getSession()).resolves.toBeNull()
      })

      it('signs in and exposes the session', async () => {
        const session = await provider.auth.login(setup.knownUser)
        expect(session.user.email).toBe(setup.knownUser.email)
        expect(session.tokens.accessToken).toBeTruthy()
        expect(new Date(session.tokens.expiresAt).getTime()).toBeGreaterThan(Date.now())

        const current = await provider.auth.getCurrentUser()
        expect(current?.id).toBe(session.user.id)
      })

      it('rejects bad credentials with UNAUTHENTICATED', async () => {
        const error = await provider.auth
          .login({ email: setup.knownUser.email, password: 'definitely-wrong' })
          .catch((caught: unknown) => caught)

        expect(isServiceError(error)).toBe(true)
        expect((error as ServiceError).code).toBe('UNAUTHENTICATED')
      })

      it('signs out', async () => {
        await provider.auth.login(setup.knownUser)
        await provider.auth.logout()
        await expect(provider.auth.getCurrentUser()).resolves.toBeNull()
      })
    })

    describe.skipIf(skip.has('user'))('user', () => {
      beforeAll(async () => {
        await provider.auth.login(setup.knownUser)
      })

      it('returns a well-formed page', async () => {
        const page = await provider.user.list({ page: 1, pageSize: 10 })
        expect(Array.isArray(page.items)).toBe(true)
        expect(page.pageInfo.page).toBe(1)
        expect(page.pageInfo.pageSize).toBe(10)
        expect(page.pageInfo.totalPages).toBeGreaterThanOrEqual(1)
        expect(page.items.length).toBeLessThanOrEqual(10)
      })

      it('returns the signed-in profile when no id is given', async () => {
        const profile = await provider.user.getProfile()
        expect(profile.email).toBe(setup.knownUser.email)
        expect(profile.createdAt).toBeTruthy()
      })

      it('throws NOT_FOUND for an unknown id', async () => {
        const error = await provider.user
          .getById('00000000-0000-4000-8000-000000000000')
          .catch((caught: unknown) => caught)

        expect(isServiceError(error)).toBe(true)
        expect((error as ServiceError).code).toBe('NOT_FOUND')
      })

      it('honours abort signals', async () => {
        const controller = new AbortController()
        controller.abort()

        const error = await provider.user
          .list({}, { signal: controller.signal })
          .catch((caught: unknown) => caught)

        expect(isServiceError(error)).toBe(true)
        expect((error as ServiceError).code).toBe('CANCELLED')
      })
    })

    describe('error discipline', () => {
      it('never leaks provider-native errors', async () => {
        const error = await provider.user
          .getById('not-a-real-id')
          .catch((caught: unknown) => caught)

        // Whatever went wrong, callers always get a ServiceError.
        expect(isServiceError(error)).toBe(true)
        expect((error as ServiceError).provider).toBe(provider.name)
      })
    })
  })
}
