/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  COMPOSITION ROOT — the only file in this app allowed to import the adapter.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Everything else in `apps/dashboard` imports `@aikitr/api-client` (interfaces) or
 * `@aikitr/auth` (`useServices()`), never `@aikitr/api-client/spring`. That is
 * what keeps HTTP, tokens and endpoint strings out of the component tree — and
 * it is enforced, not merely documented:
 *
 *   - ESLint  `businessBoundariesExempt` in `@aikitr/eslint-config/boundaries`
 *   - Runtime `scripts/check-boundaries.mjs` (source scan)
 *
 * Point `NEXT_PUBLIC_API_BASE_URL` at a running Spring Cloud gateway (or a
 * WireMock / MSW stub) for local development.
 */
import type { ServiceProvider } from '@aikitr/api-client'
import {
  createSpringServices,
  getBrowserServices,
  type SpringProviderConfig,
} from '@aikitr/api-client/spring'

/**
 * ⚠️ Next.js inlines `process.env.NEXT_PUBLIC_*` only for *statically visible*
 * property accesses. `process.env[key]` yields `undefined` in the browser.
 */
function publicEnv(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
    NEXT_PUBLIC_API_TIMEOUT_MS: process.env.NEXT_PUBLIC_API_TIMEOUT_MS,
  }
}

function buildConfig(env: Record<string, string | undefined>): SpringProviderConfig {
  const config: SpringProviderConfig = {
    baseUrl: env.NEXT_PUBLIC_API_BASE_URL ?? '',
  }
  if (env.NEXT_PUBLIC_API_TIMEOUT_MS) {
    const ms = Number(env.NEXT_PUBLIC_API_TIMEOUT_MS)
    if (Number.isFinite(ms)) config.requestTimeoutMs = ms
  }
  return config
}

function build(): ServiceProvider {
  return createSpringServices(buildConfig(publicEnv()))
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
 * Server: a **fresh instance per request**. A module-level singleton on the
 * server would let one user's access token leak into another user's render.
 */
export function createServerServices(): ServiceProvider {
  return build()
}
