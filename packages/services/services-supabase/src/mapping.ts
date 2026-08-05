import { mapProfileRow, type ProfileRow } from '@aikitr/database'
import type { Session, UserProfile, UUID } from '@aikitr/types'
import type { Session as SupabaseSession, User as SupabaseUser } from '@supabase/supabase-js'

/**
 * Supabase splits a user across two places: the immutable `auth.users` record
 * and our own `public.profiles` row. The domain model has one `User`.
 * Reassembling it is the provider's job, and only the provider's.
 */

function readString(metadata: Record<string, unknown>, key: string): string | null {
  const value = metadata[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

/** Best-effort user built from the auth record alone (profile row not loaded yet). */
export function mapAuthUser(authUser: SupabaseUser, profile?: ProfileRow | null): UserProfile {
  if (profile) {
    return {
      ...mapProfileRow(profile),
      // The auth record is the source of truth for these two.
      email: authUser.email ?? profile.email,
      emailVerified: Boolean(authUser.email_confirmed_at) || profile.email_verified,
      lastSignInAt: authUser.last_sign_in_at ?? profile.last_sign_in_at,
    }
  }

  const metadata = (authUser.user_metadata ?? {}) as Record<string, unknown>
  const email = authUser.email ?? ''

  return {
    id: authUser.id as UUID,
    email,
    emailVerified: Boolean(authUser.email_confirmed_at),
    displayName:
      readString(metadata, 'display_name') ??
      readString(metadata, 'full_name') ??
      readString(metadata, 'name') ??
      (email ? (email.split('@')[0] ?? null) : null),
    avatarUrl: readString(metadata, 'avatar_url') ?? readString(metadata, 'picture'),
    phone: authUser.phone && authUser.phone.length > 0 ? authUser.phone : null,
    status: 'active',
    currentTenantId: readString(metadata, 'current_tenant_id') as UUID | null,
    lastSignInAt: authUser.last_sign_in_at ?? null,
    locale: readString(metadata, 'locale'),
    metadata,
    bio: null,
    jobTitle: null,
    company: null,
    timezone: null,
    createdAt: authUser.created_at,
    updatedAt: authUser.updated_at ?? authUser.created_at,
  }
}

/**
 * Wraps a Supabase session around whatever user shape the caller already
 * built. Generic on purpose: token translation has nothing to do with the
 * user model, so pinning it to one type would force every caller through a
 * cast. Supabase's own auth service instantiates it as `UserProfile`.
 */
export function mapSession<TUser>(
  supabaseSession: SupabaseSession,
  user: TUser,
  tenantId: UUID | null
): Session<TUser> {
  return {
    user,
    tenantId,
    tokens: {
      accessToken: supabaseSession.access_token,
      refreshToken: supabaseSession.refresh_token || null,
      // Supabase reports seconds since epoch; the domain speaks ISO-8601.
      expiresAt: new Date(
        (supabaseSession.expires_at ?? Math.floor(Date.now() / 1000) + 3600) * 1000
      ).toISOString(),
      tokenType: 'Bearer',
    },
  }
}

/** `page`/`pageSize` → the inclusive `[from, to]` range `.range()` wants. */
export function toRange(page = 1, pageSize = 20): { from: number; to: number; page: number; pageSize: number } {
  const safePage = Math.max(1, page)
  const safeSize = Math.min(Math.max(1, pageSize), 100)
  const from = (safePage - 1) * safeSize
  return { from, to: from + safeSize - 1, page: safePage, pageSize: safeSize }
}
