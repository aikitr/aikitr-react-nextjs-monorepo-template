import type {
  AuthStateListener,
  EmailPasswordCredentials,
  OAuthLoginOptions,
  RegisterInput,
  ResetPasswordInput,
  Session,
  UpdatePasswordInput,
  Unsubscribe,
  UserProfile,
} from '@aikitr/types'

import type { RequestContext } from '../context'

/** Result of `loginWithOAuth`: the caller redirects the browser to `url`. */
export interface OAuthRedirect {
  url: string
  state?: string
}

export interface RegisterResult {
  /** Null when the backend requires email confirmation before a session exists. */
  session: Session | null
  requiresEmailConfirmation: boolean
  user: UserProfile
}

/**
 * Authentication capability.
 *
 * Every method is defined in terms of the domain model: the adapter is what
 * turns Spring Security's OAuth2 responses into a `Session`, and RFC 7807
 * problem documents into `ServiceError`. Business code sees neither.
 */
export interface AuthService {
  /** Email + password sign-in. Throws `ServiceError('UNAUTHENTICATED')` on bad credentials. */
  login: (credentials: EmailPasswordCredentials, context?: RequestContext) => Promise<Session>

  /**
   * Begin an OAuth flow (GitHub, Google, WeChat…).
   * Returns the authorization URL instead of navigating, so the caller decides
   * between a redirect, a popup, or a native web view.
   */
  loginWithOAuth: (options: OAuthLoginOptions, context?: RequestContext) => Promise<OAuthRedirect>

  /** Complete an OAuth/magic-link flow from the callback URL parameters. */
  handleAuthCallback: (params: URLSearchParams, context?: RequestContext) => Promise<Session>

  logout: (context?: RequestContext) => Promise<void>

  register: (input: RegisterInput, context?: RequestContext) => Promise<RegisterResult>

  /** Current user, or null when signed out. Never throws for "signed out". */
  getCurrentUser: (context?: RequestContext) => Promise<UserProfile | null>

  getSession: (context?: RequestContext) => Promise<Session | null>

  /** Force a token refresh. Returns null when the refresh token is dead. */
  refreshSession: (context?: RequestContext) => Promise<Session | null>

  requestPasswordReset: (input: ResetPasswordInput, context?: RequestContext) => Promise<void>

  updatePassword: (input: UpdatePasswordInput, context?: RequestContext) => Promise<void>

  /** Client-side only. Returns an unsubscribe function. */
  onAuthStateChange: (listener: AuthStateListener) => Unsubscribe
}
