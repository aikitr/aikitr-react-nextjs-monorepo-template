import type { ISODateString, Nullable, UUID } from './common'
import type { User } from './user'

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
 * `TUser` is the backend-native user shape. It defaults to the shared `User`
 * so existing code keeps working, but a provider is free to surface its own
 * user type (Spring `UserDTO`, Firebase `FirebaseUser`, …) — the app, which
 * pins exactly one backend, then consumes that native shape directly.
 */
export interface Session<TUser = User> {
  user: TUser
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

export interface AuthState<TUser = User> {
  status: AuthStatus
  session: Nullable<Session<TUser>>
  user: Nullable<TUser>
}

export type AuthChangeEvent =
  | 'SIGNED_IN'
  | 'SIGNED_OUT'
  | 'TOKEN_REFRESHED'
  | 'USER_UPDATED'
  | 'SESSION_EXPIRED'

export type AuthStateListener<TUser = User> = (
  event: AuthChangeEvent,
  session: Nullable<Session<TUser>>
) => void

/** Unsubscribe handle returned by subscription APIs. */
export type Unsubscribe = () => void
