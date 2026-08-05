import type { AuthService, OAuthRedirect, RegisterResult } from '@aikitr/services-core'
import { ServiceError } from '@aikitr/services-core'
import type {
  AuthChangeEvent as DomainAuthChangeEvent,
  AuthStateListener,
  OAuthProviderId,
  Session,
  Unsubscribe,
  UserProfile,
  UUID,
} from '@aikitr/types'
import type { AuthChangeEvent, Provider } from '@supabase/supabase-js'

import { SUPABASE_PROVIDER_NAME, type SupabaseProviderConfig, type TypedSupabaseClient } from './client'
import { toServiceError, unwrapVoid } from './errors'
import { mapAuthUser, mapSession } from './mapping'
import { fetchProfileRow } from './queries'

/**
 * Which of our OAuth ids Supabase can actually serve.
 *
 * WeChat is intentionally absent: Supabase has no first-party WeChat provider.
 * Rather than silently failing, we raise `NOT_IMPLEMENTED` and let the UI
 * feature-detect through `capabilities.oauthProviders`. A self-hosted Spring
 * gateway *does* implement WeChat — that asymmetry is exactly what
 * capabilities exist to express.
 */
const OAUTH_PROVIDER_MAP: Partial<Record<OAuthProviderId, Provider>> = {
  github: 'github',
  google: 'google',
  gitlab: 'gitlab',
  azure: 'azure',
  apple: 'apple',
}

/** Supabase's event names → ours. */
const AUTH_EVENT_MAP: Partial<Record<AuthChangeEvent, DomainAuthChangeEvent>> = {
  SIGNED_IN: 'SIGNED_IN',
  SIGNED_OUT: 'SIGNED_OUT',
  TOKEN_REFRESHED: 'TOKEN_REFRESHED',
  USER_UPDATED: 'USER_UPDATED',
}

/**
 * Supabase's native user shape is `UserProfile`: `mapAuthUser` merges the auth
 * record with the `profiles` row, so bio/jobTitle/company/timezone are always
 * present. Declaring it here — instead of leaning on the contract default —
 * is what lets a pinned app read those fields without a cast.
 */
export function createSupabaseAuthService(
  client: TypedSupabaseClient,
  config: SupabaseProviderConfig
): AuthService<UserProfile> {
  /** Assemble the domain session: auth record + profile row + tenant scope. */
  const buildSession = async (
    supabaseSession: Parameters<typeof mapSession>[0],
    context?: Parameters<typeof fetchProfileRow>[2]
  ): Promise<Session<UserProfile>> => {
    const profileRow = await fetchProfileRow(client, supabaseSession.user.id, context)
    const user = mapAuthUser(supabaseSession.user, profileRow)
    return mapSession(supabaseSession, user, user.currentTenantId)
  }

  return {
    async login(credentials, context) {
      const { data, error } = await client.auth.signInWithPassword({
        email: credentials.email.trim().toLowerCase(),
        password: credentials.password,
      })

      if (error) throw toServiceError(error, 'auth.signInWithPassword')
      if (!data.session) {
        throw ServiceError.unauthenticated('Sign-in did not return a session.', SUPABASE_PROVIDER_NAME)
      }

      return buildSession(data.session, context)
    },

    async loginWithOAuth(options): Promise<OAuthRedirect> {
      const provider = OAUTH_PROVIDER_MAP[options.provider]
      if (!provider) {
        throw ServiceError.notImplemented(`OAuth provider "${options.provider}"`, SUPABASE_PROVIDER_NAME)
      }

      const { data, error } = await client.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: options.redirectTo ?? config.authRedirectUrl,
          scopes: options.scopes?.join(' '),
          // We hand the URL back to the caller instead of navigating for them:
          // server components and native shells cannot use `window.location`.
          skipBrowserRedirect: true,
        },
      })

      if (error) throw toServiceError(error, 'auth.signInWithOAuth')
      if (!data.url) {
        throw new ServiceError({
          code: 'PROVIDER_UNAVAILABLE',
          message: 'Supabase did not return an authorization URL.',
          provider: SUPABASE_PROVIDER_NAME,
        })
      }

      return { url: data.url }
    },

    async handleAuthCallback(params, context) {
      const errorDescription = params.get('error_description') ?? params.get('error')
      if (errorDescription) {
        throw ServiceError.unauthenticated(errorDescription, SUPABASE_PROVIDER_NAME)
      }

      const code = params.get('code')
      if (!code) {
        throw ServiceError.validation(
          [{ field: 'code', message: 'Missing authorization code in the callback URL.' }],
          SUPABASE_PROVIDER_NAME
        )
      }

      const { data, error } = await client.auth.exchangeCodeForSession(code)
      if (error) throw toServiceError(error, 'auth.exchangeCodeForSession')
      if (!data.session) {
        throw ServiceError.unauthenticated('Code exchange did not return a session.', SUPABASE_PROVIDER_NAME)
      }

      return buildSession(data.session, context)
    },

    async logout() {
      unwrapVoid(await client.auth.signOut(), 'auth.signOut')
    },

    async register(input, context): Promise<RegisterResult<UserProfile>> {
      const { data, error } = await client.auth.signUp({
        email: input.email.trim().toLowerCase(),
        password: input.password,
        options: {
          emailRedirectTo: config.authRedirectUrl,
          data: {
            display_name: input.displayName,
            invitation_token: input.invitationToken,
            ...input.metadata,
          },
        },
      })

      if (error) throw toServiceError(error, 'auth.signUp')
      if (!data.user) {
        throw new ServiceError({
          code: 'UNKNOWN',
          message: 'Sign-up did not return a user.',
          provider: SUPABASE_PROVIDER_NAME,
        })
      }

      // Supabase returns `session: null` when email confirmation is required.
      if (!data.session) {
        return {
          session: null,
          requiresEmailConfirmation: true,
          user: mapAuthUser(data.user),
        }
      }

      return {
        session: await buildSession(data.session, context),
        requiresEmailConfirmation: false,
        user: mapAuthUser(data.user),
      }
    },

    async getCurrentUser(context) {
      // `getUser()` revalidates the JWT against the auth server, unlike
      // `getSession()` which trusts local storage. Worth the round trip.
      const { data, error } = await client.auth.getUser()
      if (error) {
        // "Signed out" is not an error condition in the domain contract.
        const translated = toServiceError(error, 'auth.getUser')
        if (translated.code === 'UNAUTHENTICATED') return null
        throw translated
      }
      if (!data.user) return null

      const profileRow = await fetchProfileRow(client, data.user.id, context)
      return mapAuthUser(data.user, profileRow)
    },

    async getSession(context) {
      const { data, error } = await client.auth.getSession()
      if (error) throw toServiceError(error, 'auth.getSession')
      if (!data.session) return null
      return buildSession(data.session, context)
    },

    async refreshSession(context) {
      const { data, error } = await client.auth.refreshSession()
      if (error) {
        const translated = toServiceError(error, 'auth.refreshSession')
        // A dead refresh token means "signed out", not "crash the app".
        if (translated.code === 'UNAUTHENTICATED') return null
        throw translated
      }
      if (!data.session) return null
      return buildSession(data.session, context)
    },

    async requestPasswordReset(input) {
      const { error } = await client.auth.resetPasswordForEmail(input.email.trim().toLowerCase(), {
        redirectTo: input.redirectTo ?? config.authRedirectUrl,
      })
      // Never surface "no such user" — that is a user-enumeration oracle.
      if (error) {
        const translated = toServiceError(error, 'auth.resetPasswordForEmail')
        if (translated.code === 'NOT_FOUND') return
        throw translated
      }
    },

    async updatePassword(input) {
      const { error } = await client.auth.updateUser({ password: input.newPassword })
      if (error) throw toServiceError(error, 'auth.updateUser')
    },

    onAuthStateChange(listener: AuthStateListener<UserProfile>): Unsubscribe {
      const { data } = client.auth.onAuthStateChange((event, supabaseSession) => {
        const domainEvent = AUTH_EVENT_MAP[event]
        if (!domainEvent) return // INITIAL_SESSION, PASSWORD_RECOVERY, MFA_CHALLENGE…

        if (!supabaseSession) {
          listener(domainEvent, null)
          return
        }

        // Synchronous callback, so we map from the auth record only. Consumers
        // that need the full profile refetch it — that is what TanStack Query
        // invalidation is for.
        const user = mapAuthUser(supabaseSession.user)
        listener(domainEvent, mapSession(supabaseSession, user, user.currentTenantId as UUID | null))
      })

      return () => data.subscription.unsubscribe()
    },
  }
}
