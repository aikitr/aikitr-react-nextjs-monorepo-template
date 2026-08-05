import type { AuthService, OAuthRedirect, RegisterResult } from '@aikitr/services-core'
import { ServiceError } from '@aikitr/services-core'
import type {
  AuthChangeEvent,
  AuthStateListener,
  EmailPasswordCredentials,
  OAuthLoginOptions,
  RegisterInput,
  Session,
  Unsubscribe,
  UserProfile,
  UUID,
} from '@aikitr/types'
import { createId } from '@aikitr/utils'

import { MOCK_PROVIDER_NAME, type MockStore } from './store'
import { guardAborted, unauthenticated, withLatency } from './support'

function createSession(user: UserProfile, tenantId: UUID | null): Session<UserProfile> {
  return {
    user,
    tenantId,
    tokens: {
      accessToken: `mock-access-${createId()}`,
      refreshToken: `mock-refresh-${createId()}`,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      tokenType: 'Bearer',
    },
  }
}

export function createMockAuthService(
  store: MockStore,
  latencyMs: number
): AuthService<UserProfile> {
  const listeners = new Set<AuthStateListener<UserProfile>>()

  const emit = (event: AuthChangeEvent): void => {
    for (const listener of listeners) listener(event, store.session)
  }

  return {
    async login(credentials: EmailPasswordCredentials, context) {
      guardAborted(context)
      const account = store.accounts.get(credentials.email.toLowerCase().trim())

      if (!account || account.password !== credentials.password) {
        // Deliberately identical message for both cases — no user enumeration.
        throw unauthenticated('Invalid email or password.')
      }

      store.session = createSession(account.profile, account.profile.currentTenantId)
      emit('SIGNED_IN')
      return withLatency(store.session, context, latencyMs)
    },

    async loginWithOAuth(options: OAuthLoginOptions, context): Promise<OAuthRedirect> {
      guardAborted(context)
      const redirectTo = options.redirectTo ?? 'http://localhost:3000/auth/callback'
      return withLatency(
        { url: `${redirectTo}?provider=${options.provider}&code=mock-code`, state: 'mock-state' },
        context,
        latencyMs
      )
    },

    async handleAuthCallback(params, context) {
      guardAborted(context)
      if (params.get('code') !== 'mock-code') {
        throw unauthenticated('Invalid authorization code.')
      }
      const account = store.accounts.values().next().value
      if (!account) throw unauthenticated()

      store.session = createSession(account.profile, account.profile.currentTenantId)
      emit('SIGNED_IN')
      return withLatency(store.session, context, latencyMs)
    },

    async logout(context) {
      guardAborted(context)
      store.session = null
      emit('SIGNED_OUT')
      await withLatency(undefined, context, latencyMs)
    },

    async register(input: RegisterInput, context): Promise<RegisterResult<UserProfile>> {
      guardAborted(context)
      const email = input.email.toLowerCase().trim()

      if (store.accounts.has(email)) {
        throw new ServiceError({
          code: 'CONFLICT',
          message: 'An account with this email already exists.',
          provider: MOCK_PROVIDER_NAME,
        })
      }
      if (input.password.length < 8) {
        throw ServiceError.validation(
          [{ field: 'password', message: 'Password must be at least 8 characters.' }],
          MOCK_PROVIDER_NAME
        )
      }

      const timestamp = new Date().toISOString()
      const profile = {
        id: createId() as UUID,
        email,
        emailVerified: false,
        displayName: input.displayName ?? email.split('@')[0] ?? 'User',
        avatarUrl: null,
        phone: null,
        status: 'active' as const,
        currentTenantId: null,
        lastSignInAt: null,
        locale: 'zh-CN',
        metadata: input.metadata ?? {},
        bio: null,
        jobTitle: null,
        company: null,
        timezone: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      }

      store.accounts.set(email, { password: input.password, profile })
      store.profiles.set(profile.id, profile)

      return withLatency(
        { session: null, requiresEmailConfirmation: true, user: profile },
        context,
        latencyMs
      )
    },

    async getCurrentUser(context) {
      guardAborted(context)
      return withLatency(store.session?.user ?? null, context, latencyMs)
    },

    async getSession(context) {
      guardAborted(context)
      return withLatency(store.session, context, latencyMs)
    },

    async refreshSession(context) {
      guardAborted(context)
      if (!store.session) return null
      store.session = createSession(store.session.user, store.session.tenantId)
      emit('TOKEN_REFRESHED')
      return withLatency(store.session, context, latencyMs)
    },

    async requestPasswordReset(input, context) {
      guardAborted(context)
      // Never reveal whether the address exists.
      void input
      await withLatency(undefined, context, latencyMs)
    },

    async updatePassword(input, context) {
      guardAborted(context)
      if (!store.session) throw unauthenticated()

      const account = store.accounts.get(store.session.user.email)
      if (!account) throw unauthenticated()
      if (input.newPassword.length < 8) {
        throw ServiceError.validation(
          [{ field: 'newPassword', message: 'Password must be at least 8 characters.' }],
          MOCK_PROVIDER_NAME
        )
      }
      account.password = input.newPassword
      emit('USER_UPDATED')
      await withLatency(undefined, context, latencyMs)
    },

    onAuthStateChange(listener: AuthStateListener<UserProfile>): Unsubscribe {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
