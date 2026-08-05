import type {
  AuthStateListener,
  EmailPasswordCredentials,
  OAuthLoginOptions,
  RegisterInput,
  ResetPasswordInput,
  Session,
  UpdatePasswordInput,
  Unsubscribe,
} from '@aikitr/types'

import type { AppUser } from '../app-user'
import type { RequestContext } from '../context'

/** Result of `loginWithOAuth`: the caller redirects the browser to `url`. */
export interface OAuthRedirect {
  url: string
  state?: string
}

export interface RegisterResult<TUser = AppUser> {
  /** Null when the provider requires email confirmation before a session exists. */
  session: Session<TUser> | null
  requiresEmailConfirmation: boolean
  user: TUser
}

/**
 * Authentication capability.
 *
 * Implemented by Supabase Auth, Spring Security OAuth2, Firebase Auth, …
 * Business code only ever sees this interface.
 *
 * `TUser` is the backend-native user shape. The contract no longer forces a
 * single shared `User` type — each provider declares its own (Supabase auth
 * record, Spring `UserDTO`, Firebase `FirebaseUser`) and the app, which pins
 * exactly one backend, consumes that native shape directly. The default
 * resolves through `AppUserRegistry`; see `app-user.ts`.
 */
export interface AuthService<TUser = AppUser> {
  /** Email + password sign-in. Throws `ServiceError('UNAUTHENTICATED')` on bad credentials. */
  login: (credentials: EmailPasswordCredentials, context?: RequestContext) => Promise<Session<TUser>>

  /**
   * Begin an OAuth flow (GitHub, Google, WeChat…).
   * Returns the authorization URL instead of navigating, so the caller decides
   * between a redirect, a popup, or a native web view.
   */
  loginWithOAuth: (options: OAuthLoginOptions, context?: RequestContext) => Promise<OAuthRedirect>

  /** Complete an OAuth/magic-link flow from the callback URL parameters. */
  handleAuthCallback: (params: URLSearchParams, context?: RequestContext) => Promise<Session<TUser>>

  logout: (context?: RequestContext) => Promise<void>

  register: (input: RegisterInput, context?: RequestContext) => Promise<RegisterResult<TUser>>

  /** Current user, or null when signed out. Never throws for "signed out". */
  getCurrentUser: (context?: RequestContext) => Promise<TUser | null>

  getSession: (context?: RequestContext) => Promise<Session<TUser> | null>

  /** Force a token refresh. Returns null when the refresh token is dead. */
  refreshSession: (context?: RequestContext) => Promise<Session<TUser> | null>

  requestPasswordReset: (input: ResetPasswordInput, context?: RequestContext) => Promise<void>

  updatePassword: (input: UpdatePasswordInput, context?: RequestContext) => Promise<void>

  /** Client-side only. Returns an unsubscribe function. */
  onAuthStateChange: (listener: AuthStateListener<TUser>) => Unsubscribe
}
