/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  COMPOSITION ROOT — the only file in this app that names a backend.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Three apps, three composition roots, one shared UI — and each pins exactly
 * one backend:
 *
 *   apps/portal     → supabase
 *   apps/admin      → selfhosted   (Spring Boot)
 *   apps/dashboard  → supabase     ← you are here
 *
 * Nothing outside this file may import a provider. Both boundary guards
 * enforce it; `scripts/check-boundaries.mjs` also cross-checks the list below
 * against `aikitr.serviceProviders` in package.json and rejects a second
 * entry, so "just add mock for local dev" cannot happen by accident.
 *
 * ## Why pinned rather than env-selected
 *
 * A runtime choice makes the user type a union of every registered backend,
 * and every read site has to re-narrow it. Pinning resolves `AppUser` to one
 * concrete shape for the entire app. `assertPinnedProvider` turns a leftover
 * `NEXT_PUBLIC_SERVICE_PROVIDER` into a boot error instead of a no-op.
 */
import {
  assertPinnedProvider,
  createServices,
  getBrowserServices,
  supabaseConfigFromEnv,
  type ServiceProvider,
} from '@aikitr/services'
import { supabaseProvider } from '@aikitr/services/supabase'
import type { UserProfile } from '@aikitr/types'

/**
 * Register this app's backend-native user with the shared layers.
 *
 * Resolves `AppUser` — used by `@aikitr/hooks` and `@aikitr/auth` — to
 * Supabase's `UserProfile`, for this app's `tsc` program only. Kept beside the
 * `provider: 'supabase'` literal so the two cannot drift unnoticed.
 */
declare module '@aikitr/services-core' {
  interface AppUserRegistry {
    user: UserProfile
  }
}

/** Re-exported so app code can name the type without reaching for a provider subpath. */
export type DashboardUser = UserProfile

/** The single provider compiled into this bundle. */
const registry = [supabaseProvider]

/**
 * ⚠️ Next.js inlines `process.env.NEXT_PUBLIC_*` only for *statically visible*
 * property accesses. `process.env[key]` yields `undefined` in the browser.
 */
function publicEnv(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_SERVICE_PROVIDER: process.env.NEXT_PUBLIC_SERVICE_PROVIDER,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_DISABLE_REALTIME: process.env.NEXT_PUBLIC_DISABLE_REALTIME,
  }
}

function build(): ServiceProvider {
  const env = publicEnv()
  assertPinnedProvider('supabase', { env })

  return createServices({
    provider: 'supabase',
    config: supabaseConfigFromEnv(env),
    registry,
  })
}

/**
 * Client component entry point — must be SSR-safe.
 *
 * Called from a `'use client'` provider that Next.js still renders on the
 * server for the initial HTML. On the server we build a fresh instance per
 * request (no module-level singleton, so one user's session can't leak into
 * another's render); in the browser we reuse the shared tab singleton.
 */
export function getClientServices(): ServiceProvider {
  if (typeof window === 'undefined') {
    return build()
  }
  return getBrowserServices(build)
}

/** Server: a fresh instance per request, never a module-level singleton. */
export function createServerServices(): ServiceProvider {
  return build()
}
