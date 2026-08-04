/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  COMPOSITION ROOT — the only file in this app that names a backend.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * `apps/admin` runs on the **self-hosted** provider (a Spring Boot REST API),
 * while `apps/portal` runs on Supabase. They share every hook, every component
 * and every page-level pattern; the difference lives entirely in these ~20
 * lines. That is the strongest available proof that the adapter layer is real
 * and not decorative.
 *
 * Both boundary guards single this path out by name:
 *   - ESLint  `compositionRootException` in @aikitr/eslint-config/boundaries
 *   - Runtime `scripts/check-boundaries.mjs` (source scan, rule 2b)
 */
import {
  createServicesFromEnv,
  getBrowserServices,
  type ServiceProvider,
} from '@aikitr/services'
import { mockProvider } from '@aikitr/services/mock'
import { selfhostedProvider } from '@aikitr/services/selfhosted'

/** Providers this app is willing to ship. Supabase is deliberately absent. */
const registry = [selfhostedProvider, mockProvider]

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
  return createServicesFromEnv({
    env: publicEnv(),
    fallback: 'mock',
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
