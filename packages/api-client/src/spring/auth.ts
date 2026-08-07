import type { AuthChangeEvent, AuthStateListener, Session, Unsubscribe, UUID } from '@aikitr/types'

import type { AuthService, OAuthRedirect, RegisterResult } from '../contracts'
import { PROVIDER_NAME, ServiceError } from '../contracts'

import { requestOptions, type SpringContext } from './client'
import { mapTokens, mapUserDTO, type LoginResponseDTO, type UserDTO } from './dto'
import { call } from './errors'
import { isExpired } from './token-store'

interface RegisterResponseDTO {
  user: UserDTO
  requiresEmailConfirmation: boolean
  accessToken?: string
  refreshToken?: string | null
  expiresIn?: number
  tenantId?: string | null
}

function createState(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
}

/**
 * Spring Security / OAuth2 adapter.
 *
 * Endpoint paths and wire shapes are the only backend-specific things here.
 * The *behaviour* — that "signed out" is `null` rather than a throw, that a
 * dead refresh token emits `SESSION_EXPIRED` exactly once, that a failed
 * logout still clears local state — is dictated by `AuthService` and is what
 * the contract suite pins down.
 */
export function createSpringAuthService(context: SpringContext): AuthService {
  const { http, tokens, config } = context
  const listeners = new Set<AuthStateListener>()
  let currentSession: Session | null = null

  const emit = (event: AuthChangeEvent, session: Session | null): void => {
    currentSession = session
    for (const listener of listeners) listener(event, session)
  }

  const sessionFrom = (dto: LoginResponseDTO): Session => {
    const user = mapUserDTO(dto.user)
    return {
      user,
      tenantId: (dto.tenantId as UUID | null) ?? user.currentTenantId,
      tokens: mapTokens(dto),
    }
  }

  // Declared up front so `getSession` can reuse them without `this`.
  const getCurrentUser: AuthService['getCurrentUser'] = async (ctx) => {
    if (!tokens.get()) return null
    try {
      const dto = await call('auth.me', () => http.get<UserDTO>('/auth/me', requestOptions(ctx)))
      return mapUserDTO(dto)
    } catch (error) {
      // A 401 here means "signed out", which the contract models as `null`.
      if (error instanceof ServiceError && error.code === 'UNAUTHENTICATED') return null
      throw error
    }
  }

  const refreshSession: AuthService['refreshSession'] = async (ctx) => {
    const stored = tokens.get()
    if (!stored?.refreshToken) {
      emit('SESSION_EXPIRED', null)
      return null
    }

    try {
      const response = await call('auth.refresh', () =>
        http.post<LoginResponseDTO>(
          config.refreshPath ?? '/auth/refresh',
          { refreshToken: stored.refreshToken },
          { ...requestOptions(ctx), skipAuth: true }
        )
      )

      const session = sessionFrom(response)
      tokens.set(session.tokens)
      emit('TOKEN_REFRESHED', session)
      return session
    } catch (error) {
      if (error instanceof ServiceError && error.code === 'UNAUTHENTICATED') {
        tokens.set(null)
        emit('SESSION_EXPIRED', null)
        return null
      }
      throw error
    }
  }

  return {
    async login(credentials, ctx) {
      const response = await call('auth.login', () =>
        http.post<LoginResponseDTO>(
          '/auth/login',
          { email: credentials.email.trim().toLowerCase(), password: credentials.password },
          { ...requestOptions(ctx), skipAuth: true }
        )
      )

      const session = sessionFrom(response)
      tokens.set(session.tokens)
      emit('SIGNED_IN', session)
      return session
    },

    async loginWithOAuth(options): Promise<OAuthRedirect> {
      // `/oauth2/authorization/{registrationId}` is a *redirect* endpoint, not
      // a JSON API. We build the URL and hand it back, so the caller can choose
      // between a full navigation, a popup, or a native web view.
      const pattern = config.oauthAuthorizePath ?? '/oauth2/authorization/{provider}'
      const base = config.baseUrl.replace(/\/+$/, '')
      const path = pattern.replace('{provider}', options.provider).replace(/^\/+/, '')

      const state = createState()
      const query = new URLSearchParams({ state })
      if (options.redirectTo) query.set('redirect_uri', options.redirectTo)
      if (options.scopes?.length) query.set('scope', options.scopes.join(' '))

      return { url: `${base}/${path}?${query.toString()}`, state }
    },

    async handleAuthCallback(params, ctx) {
      const failure = params.get('error_description') ?? params.get('error')
      if (failure) throw ServiceError.unauthenticated(failure, PROVIDER_NAME)

      const code = params.get('code')
      if (!code) {
        throw ServiceError.validation(
          [{ field: 'code', message: 'Missing authorization code in the callback URL.' }],
          PROVIDER_NAME
        )
      }

      const response = await call('auth.oauthCallback', () =>
        http.post<LoginResponseDTO>(
          '/auth/oauth/callback',
          { code, state: params.get('state'), provider: params.get('provider') },
          { ...requestOptions(ctx), skipAuth: true }
        )
      )

      const session = sessionFrom(response)
      tokens.set(session.tokens)
      emit('SIGNED_IN', session)
      return session
    },

    async logout(ctx) {
      try {
        await call('auth.logout', () =>
          http.post<void>('/auth/logout', undefined, requestOptions(ctx))
        )
      } finally {
        // Even when the server call fails, the local session must go.
        tokens.set(null)
        emit('SIGNED_OUT', null)
      }
    },

    async register(input, ctx): Promise<RegisterResult> {
      const response = await call('auth.register', () =>
        http.post<RegisterResponseDTO>(
          '/auth/register',
          {
            email: input.email.trim().toLowerCase(),
            password: input.password,
            displayName: input.displayName,
            invitationToken: input.invitationToken,
            metadata: input.metadata,
          },
          { ...requestOptions(ctx), skipAuth: true }
        )
      )

      const user = mapUserDTO(response.user)

      if (response.requiresEmailConfirmation || !response.accessToken) {
        return { session: null, requiresEmailConfirmation: true, user }
      }

      const session: Session = {
        user,
        tenantId: (response.tenantId as UUID | null) ?? user.currentTenantId,
        tokens: mapTokens({
          accessToken: response.accessToken,
          refreshToken: response.refreshToken ?? null,
          expiresIn: response.expiresIn ?? 3600,
        }),
      }

      tokens.set(session.tokens)
      emit('SIGNED_IN', session)
      return { session, requiresEmailConfirmation: false, user }
    },

    getCurrentUser,

    async getSession(ctx) {
      const stored = tokens.get()
      if (!stored) return null

      if (isExpired(stored)) return refreshSession(ctx)

      // Reuse the cached session when the token still matches; otherwise
      // rebuild it from `/auth/me` so a page reload restores full state.
      if (currentSession && currentSession.tokens.accessToken === stored.accessToken) {
        return currentSession
      }

      const user = await getCurrentUser(ctx)
      if (!user) return null

      const session: Session = { user, tokens: stored, tenantId: user.currentTenantId }
      currentSession = session
      return session
    },

    refreshSession,

    async requestPasswordReset(input, ctx) {
      await call('auth.requestPasswordReset', () =>
        http.post<void>(
          '/auth/password/reset-request',
          { email: input.email.trim().toLowerCase(), redirectTo: input.redirectTo },
          { ...requestOptions(ctx), skipAuth: true }
        )
      )
    },

    async updatePassword(input, ctx) {
      await call('auth.updatePassword', () =>
        http.put<void>(
          '/auth/password',
          { currentPassword: input.currentPassword, newPassword: input.newPassword },
          requestOptions(ctx)
        )
      )
      emit('USER_UPDATED', currentSession)
    },

    onAuthStateChange(listener: AuthStateListener): Unsubscribe {
      listeners.add(listener)

      // Another tab signing out must sign this one out too.
      const unsubscribeStore = tokens.subscribe?.((value) => {
        if (!value && currentSession) {
          currentSession = null
          listener('SIGNED_OUT', null)
        }
      })

      return () => {
        listeners.delete(listener)
        unsubscribeStore?.()
      }
    },
  }
}
