/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  COMPOSITION ROOT — the only file in this app that names a backend.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * `apps/admin` runs on the **self-hosted** provider (a Spring Boot REST API),
 * while `apps/portal` and `apps/dashboard` run on Supabase. They share every
 * hook, every component and every page-level pattern; the difference lives
 * entirely in these files. That is the strongest available proof that the
 * adapter layer is real and not decorative.
 *
 * ## One app, one backend
 *
 * The provider is **pinned at compile time**, not read from the environment.
 * `createServicesFromEnv` would return `ServiceProvider<UserDTO | UserProfile>`
 * — the honest type for a runtime choice — and every downstream read would
 * need re-narrowing. Pinning it here gives the whole app `UserDTO` with no
 * casts. `assertPinnedProvider` turns a stale `NEXT_PUBLIC_SERVICE_PROVIDER`
 * into a boot-time error instead of a silently ignored variable.
 *
 * Offline / CI development does **not** switch to the mock provider: that
 * would be a second backend in one app, with a different user shape. Point
 * `NEXT_PUBLIC_API_BASE_URL` at a local stub (MSW, WireMock, `spring-boot:run`
 * with an in-memory profile) instead — same adapter, same types, same code
 * path that ships.
 *
 * Both boundary guards single this path out by name:
 *   - ESLint  `compositionRootException` in @aikitr/eslint-config/boundaries
 *   - Runtime `scripts/check-boundaries.mjs` (source scan, rule 2b/2c)
 */
import {
  assertPinnedProvider,
  createServices,
  getBrowserServices,
  selfhostedConfigFromEnv,
  type ServiceProvider,
} from '@aikitr/services'
import { selfhostedProvider, type UserDTO } from '@aikitr/services/selfhosted'

/**
 * Register this app's backend-native user with the shared layers.
 *
 * `@aikitr/hooks` and `@aikitr/auth` are compiled once for all three apps, so
 * they speak `AppUser` rather than any concrete shape. This augmentation is
 * what resolves `AppUser` to Spring's `UserDTO` *inside this app's `tsc`
 * program only* — `apps/portal` resolves the very same sources to
 * `UserProfile`. It lives here, next to the `provider: 'selfhosted'` literal,
 * because these two statements have to agree: if they drift, `build()` below
 * stops satisfying its own return type.
 *
 * Consequences worth knowing: `UserDTO.status` is an unvalidated `string`
 * (Spring's wire format), and there is no `metadata` — the role lives in
 * `attributes`. Components narrow it; nothing maps it behind your back.
 */
declare module '@aikitr/services-core' {
  interface AppUserRegistry {
    user: UserDTO
  }
}

/** Re-exported so app code can name the type without reaching for a provider subpath. */
export type AdminUser = UserDTO

/** The single provider compiled into this bundle. */
const registry = [selfhostedProvider]

/**
 * ⚠️ Next.js inlines `process.env.NEXT_PUBLIC_*` only for *statically visible*
 * property accesses. `process.env[key]` yields `undefined` in the browser.
 */
function publicEnv(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_SERVICE_PROVIDER: process.env.NEXT_PUBLIC_SERVICE_PROVIDER,
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
    NEXT_PUBLIC_API_TIMEOUT_MS: process.env.NEXT_PUBLIC_API_TIMEOUT_MS,
  }
}

function build(): ServiceProvider {
  const env = publicEnv()
  assertPinnedProvider('selfhosted', { env })

  return createServices({
    provider: 'selfhosted',
    config: selfhostedConfigFromEnv(env),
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

/**
 * Server: a **fresh instance per request**. A module-level singleton would let
 * one operator's bearer token leak into another operator's render.
 */
export function createServerServices(): ServiceProvider {
  return build()
}
