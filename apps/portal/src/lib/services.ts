/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  COMPOSITION ROOT — the only file in this app that names a backend.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Both boundary guards single this path out by name:
 *   - ESLint  `compositionRootException` in @aikitr/eslint-config/boundaries
 *   - Runtime `scripts/check-boundaries.mjs` (source scan, rule 2b)
 *
 * Everywhere else — pages, components, hooks — receives a `ServiceProvider`
 * through `<ServicesProvider>` and cannot tell Supabase from Spring Boot.
 *
 * ## Swapping the backend
 *
 * 1. Add the provider to `registry` below.
 * 2. Add its name to `aikitr.serviceProviders` in package.json.
 * 3. Set `NEXT_PUBLIC_SERVICE_PROVIDER` in `.env`.
 *
 * No file under `src/app` or `src/components` changes. That is the whole point.
 */
import {
  createServicesFromEnv,
  getBrowserServices,
  type ServiceProvider,
} from '@aikitr/services'
import { mockProvider } from '@aikitr/services/mock'
import { supabaseProvider } from '@aikitr/services/supabase'

/**
 * Registry = the providers this app is willing to ship.
 *
 * Deliberately *not* `@aikitr/services/auto`: that would pull every SDK into
 * the client bundle. The portal only ever runs on Supabase (production) or
 * mock (demo, CI, Storybook), so those are the only two compiled in.
 */
const registry = [supabaseProvider, mockProvider]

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
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  }
}

function build(): ServiceProvider {
  return createServicesFromEnv({
    env: publicEnv(),
    fallback: 'mock',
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
