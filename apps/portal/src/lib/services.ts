/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  COMPOSITION ROOT — the only file in this app that names a backend.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Both boundary guards single this path out by name:
 *   - ESLint  `compositionRootException` in @aikitr/eslint-config/boundaries
 *   - Runtime `scripts/check-boundaries.mjs` (source scan, rule 2b/2c)
 *
 * Everywhere else — pages, components, hooks — receives a `ServiceProvider`
 * through `<ServicesProvider>` and cannot tell Supabase from Spring Boot.
 *
 * ## One app, one backend
 *
 * The provider is **pinned at compile time**. Reading it from the environment
 * (`createServicesFromEnv`) would make the user type a union of every backend
 * in the registry, and every read site would have to re-narrow it. Pinning
 * gives the whole app Supabase's native `UserProfile` for free —
 * `useProfile().data.bio` type-checks here and, correctly, does not in
 * `apps/admin`, whose Spring DTO has no such column.
 *
 * `assertPinnedProvider` makes a stale `NEXT_PUBLIC_SERVICE_PROVIDER` fail at
 * boot rather than being silently ignored.
 *
 * ## Swapping the backend
 *
 * 1. Swap the two `supabase` names below for the new provider.
 * 2. Point the `AppUserRegistry` augmentation at that provider's user type.
 * 3. Update `aikitr.serviceProviders` in package.json (one entry — the guard
 *    rejects a second).
 *
 * No file under `src/app` or `src/components` changes, except where it reads a
 * field the new backend genuinely does not have. That is the point: the
 * compiler tells you exactly which ones.
 *
 * ## Local development
 *
 * Run the real thing (`supabase start`) rather than swapping in the mock
 * provider — a second provider in one app means a second user shape, which is
 * what this pinning exists to prevent. `@aikitr/services-mock` remains for
 * unit tests, which construct it directly instead of going through the
 * registry.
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
 * `@aikitr/hooks` and `@aikitr/auth` are compiled once for all three apps and
 * speak `AppUser`. This augmentation resolves it to `UserProfile` *inside this
 * app's `tsc` program only*; `apps/admin` resolves the same sources to
 * `UserDTO`. It sits next to the `provider: 'supabase'` literal because the
 * two must agree — if they drift, `build()` stops satisfying its return type.
 */
declare module '@aikitr/services-core' {
  interface AppUserRegistry {
    user: UserProfile
  }
}

/** Re-exported so app code can name the type without reaching for a provider subpath. */
export type PortalUser = UserProfile

/** The single provider compiled into this bundle. */
const registry = [supabaseProvider]

/**
 * ⚠️ Next.js inlines `process.env.NEXT_PUBLIC_*` only for *statically visible*
 * property accesses. `process.env[key]` yields `undefined` in the browser.
 * Hence this explicit object literal rather than passing `process.env` around.
 */
function publicEnv(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_SERVICE_PROVIDER: process.env.NEXT_PUBLIC_SERVICE_PROVIDER,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SUPABASE_AUTH_REDIRECT_URL: process.env.NEXT_PUBLIC_SUPABASE_AUTH_REDIRECT_URL,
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
 * This is called from a `'use client'` provider that Next.js still renders on
 * the server for the initial HTML. On the server we build a fresh instance per
 * request (no module-level singleton, so one user's session can't leak into
 * another's render); in the browser we reuse the shared tab singleton.
 */
export function getClientServices(): ServiceProvider {
  if (typeof window === 'undefined') {
    return build()
  }
  return getBrowserServices(build)
}

/**
 * Server: a **fresh instance per request**.
 *
 * A module-level singleton on the server would let one user's access token
 * leak into another user's render. Never cache this.
 */
export function createServerServices(): ServiceProvider {
  return build()
}
