import type { ISODateString, Nullable, UUID } from './common'
import type { UserProfile } from './user'

export const OAUTH_PROVIDERS = ['github', 'google', 'wechat', 'gitlab', 'azure', 'apple'] as const
export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number]

/** Tokens are opaque to business code — only the transport layer ever reads them. */
export interface AuthTokens {
  accessToken: string
  refreshToken: Nullable<string>
  /** Absolute expiry, not a TTL: clocks drift, deadlines do not. */
  expiresAt: ISODateString
  tokenType: 'Bearer'
}

/**
 * A signed-in session.
 *
 * `user` is the domain `UserProfile`, never a wire DTO. The Spring adapter
 * maps at the boundary (`mapUserDTO`), so nothing above it has to know the
 * backend sends `attributes` where the domain says `metadata`.
 */
export interface Session {
  user: UserProfile
  tokens: AuthTokens
  /** Tenant context this session is scoped to, if the platform is multi-tenant. */
  tenantId: Nullable<UUID>
}

export interface EmailPasswordCredentials {
  email: string
  password: string
}

export interface OAuthLoginOptions {
  provider: OAuthProviderId
  redirectTo?: string
  scopes?: string[]
}

export interface RegisterInput {
  email: string
  password: string
  displayName?: string
  /** Invitation token when the user was invited into an existing tenant. */
  invitationToken?: string
  metadata?: Record<string, unknown>
}

export interface ResetPasswordInput {
  email: string
  redirectTo?: string
}

export interface UpdatePasswordInput {
  currentPassword?: string
  newPassword: string
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

export interface AuthState {
  status: AuthStatus
  session: Nullable<Session>
  user: Nullable<UserProfile>
}

export type AuthChangeEvent =
  'SIGNED_IN' | 'SIGNED_OUT' | 'TOKEN_REFRESHED' | 'USER_UPDATED' | 'SESSION_EXPIRED'

export type AuthStateListener = (event: AuthChangeEvent, session: Nullable<Session>) => void

/** Unsubscribe handle returned by subscription APIs. */
export type Unsubscribe = () => void
