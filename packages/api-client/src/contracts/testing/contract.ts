import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { isServiceError, type ServiceError } from '../errors'
import type { ServiceProvider } from '../provider'

export interface ProviderContractSetup {
  /** Build a fresh provider instance. Called once per suite. */
  createProvider: () => ServiceProvider | Promise<ServiceProvider>
  /** Credentials of a user that exists in the fixture/backend. */
  knownUser: { email: string; password: string }
  /** Skip groups a deployment legitimately cannot satisfy (e.g. no payments yet). */
  skip?: Array<'auth' | 'user' | 'tenant' | 'storage' | 'notification' | 'payment'>
}

/**
 * Behavioural acceptance suite for an implementation of `ServiceProvider`.
 *
 * It asserts the things the contract promises but TypeScript cannot check:
 * that "signed out" is `null` rather than a throw, that every failure arrives
 * as a `ServiceError` with the right code, that an aborted request surfaces as
 * `CANCELLED`, that pagination is one-based on the way out.
 *
 * The Spring adapter runs it against an in-process fake gateway; point it at a
 * real environment and the same file becomes a smoke test:
 *
 * ```ts
 * describeProviderContract('spring', {
 *   createProvider: () => createSpringServices({ baseUrl, adapter }),
 *   knownUser: { email: 'demo@aikitr.dev', password: 'demo-password' },
 * })
 * ```
 */
export function describeProviderContract(name: string, setup: ProviderContractSetup): void {
  const skip = new Set(setup.skip ?? [])

  describe(`service provider contract: ${name}`, () => {
    let provider: ServiceProvider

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
