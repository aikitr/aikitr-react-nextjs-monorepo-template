/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  COMPOSITION ROOT — the only file in this app that names a backend.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Three apps, three composition roots, one shared UI:
 *
 *   apps/portal     → supabase  + mock
 *   apps/admin      → selfhosted + mock   (Spring Boot)
 *   apps/dashboard  → supabase  + mock    ← you are here
 *
 * Nothing outside this file may import a provider. Both boundary guards
 * enforce it; `scripts/check-boundaries.mjs` also cross-checks the list below
 * against `aikitr.serviceProviders` in package.json, so an undeclared provider
 * sneaking in fails CI.
 */
import {
  createServicesFromEnv,
  getBrowserServices,
  type ServiceProvider,
} from '@aikitr/services'
import { mockProvider } from '@aikitr/services/mock'
import { supabaseProvider } from '@aikitr/services/supabase'

const registry = [supabaseProvider, mockProvider]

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
  return createServicesFromEnv({
    env: publicEnv(),
    fallback: 'mock',
    registry,
  })
}

/** Browser: one instance per tab — realtime channels must not be duplicated. */
export function getClientServices(): ServiceProvider {
  return getBrowserServices(build)
}

/** Server: a fresh instance per request, never a module-level singleton. */
export function createServerServices(): ServiceProvider {
  return build()
}
