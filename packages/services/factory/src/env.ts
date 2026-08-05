import { SERVICE_PROVIDER_NAMES, type ServiceProviderName } from '@aikitr/services-core'
import type { EnvSource } from '@aikitr/utils'

import type { ProviderConfigMap } from './config'

/**
 * Reading configuration from the environment — with one large caveat.
 *
 * ## The Next.js trap
 *
 * `NEXT_PUBLIC_*` variables are **not** available at runtime in the browser.
 * The compiler performs a *textual* substitution of literal member accesses
 * (`process.env.NEXT_PUBLIC_FOO`). A dynamic lookup — `env[key]`, which is
 * exactly what a generic helper does — is never substituted, so in a client
 * bundle it evaluates to `undefined`.
 *
 * Therefore these helpers take an explicit `EnvSource`, and the app's
 * composition root is expected to hand over an object literal built from
 * literal accesses:
 *
 * ```ts
 * const env = {
 *   NEXT_PUBLIC_SERVICE_PROVIDER: process.env.NEXT_PUBLIC_SERVICE_PROVIDER,
 *   NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
 * }
 * ```
 *
 * Verbose, but it is the only spelling that survives the client build, and the
 * validation logic below is still shared instead of copy-pasted per app.
 */

export const PROVIDER_ENV_KEYS = ['NEXT_PUBLIC_SERVICE_PROVIDER', 'SERVICE_PROVIDER'] as const

export interface ResolveProviderNameOptions {
  env?: EnvSource
  /** Used when no variable is set. `mock` keeps a fresh clone bootable. */
  fallback?: ServiceProviderName
  keys?: readonly string[]
}

function isProviderName(value: string): value is ServiceProviderName {
  return (SERVICE_PROVIDER_NAMES as readonly string[]).includes(value)
}

/**
 * Pick the provider named by the environment.
 *
 * Throws on an unknown value rather than silently falling back: a typo in
 * `SERVICE_PROVIDER` that quietly boots the mock backend in production is a
 * far worse outcome than a failed deploy.
 */
export function resolveProviderName(options: ResolveProviderNameOptions = {}): ServiceProviderName {
  const env = options.env ?? (process.env as EnvSource)
  const keys = options.keys ?? PROVIDER_ENV_KEYS

  for (const key of keys) {
    const raw = env[key]?.trim()
    if (raw === undefined || raw === '') continue
    if (!isProviderName(raw)) {
      throw new Error(
        `Invalid value "${raw}" for "${key}". ` +
          `Expected one of: ${SERVICE_PROVIDER_NAMES.join(', ')}.`
      )
    }
    return raw
  }

  return options.fallback ?? 'mock'
}

/**
 * Fail fast when the environment asks for a backend this app cannot serve.
 *
 * An app that pins its provider (`createServices({ provider: 'selfhosted' })`)
 * ignores `SERVICE_PROVIDER` by construction — only one adapter is compiled
 * into the bundle, so there is nothing to switch to. Ignoring it *silently* is
 * the footgun: someone copies `NEXT_PUBLIC_SERVICE_PROVIDER=supabase` into the
 * admin deployment, sees no error, and concludes the swap took effect while
 * the app keeps talking to Spring.
 *
 * Call this from the composition root. Absent or matching values are fine; a
 * mismatch throws at boot, which is the cheapest possible place to find out.
 */
export function assertPinnedProvider(
  pinned: ServiceProviderName,
  options: { env?: EnvSource; keys?: readonly string[] } = {}
): void {
  const env = options.env ?? (process.env as EnvSource)
  const keys = options.keys ?? PROVIDER_ENV_KEYS

  for (const key of keys) {
    const raw = env[key]?.trim()
    if (raw === undefined || raw === '') continue
    if (raw === pinned) return

    throw new Error(
      `"${key}" is set to "${raw}", but this app is pinned to the "${pinned}" provider ` +
        `and does not bundle any other adapter. Either remove the variable or deploy the ` +
        `app whose composition root wires "${raw}".`
    )
  }
}

function required(env: EnvSource, key: string): string {
  const value = env[key]?.trim()
  if (value === undefined || value === '') {
    throw new Error(
      `Missing environment variable "${key}". It is required by the selected ` +
        `service provider. See .env.example.`
    )
  }
  return value
}

/** Build a Supabase config from conventional env keys. */
export function supabaseConfigFromEnv(env: EnvSource): ProviderConfigMap['supabase'] {
  return {
    url: required(env, 'NEXT_PUBLIC_SUPABASE_URL'),
    anonKey: required(env, 'NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    ...(env['NEXT_PUBLIC_SUPABASE_AUTH_REDIRECT_URL']
      ? { authRedirectUrl: env['NEXT_PUBLIC_SUPABASE_AUTH_REDIRECT_URL'] }
      : {}),
    ...(env['NEXT_PUBLIC_DISABLE_REALTIME'] === 'true' ? { disableRealtime: true } : {}),
  }
}

/** Build a self-hosted (Spring Cloud) config from conventional env keys. */
export function selfhostedConfigFromEnv(env: EnvSource): ProviderConfigMap['selfhosted'] {
  return {
    baseUrl: required(env, 'NEXT_PUBLIC_API_BASE_URL'),
    ...(env['NEXT_PUBLIC_API_TIMEOUT_MS']
      ? { requestTimeoutMs: Number(env['NEXT_PUBLIC_API_TIMEOUT_MS']) }
      : {}),
  }
}

/**
 * Build a mock config from conventional env keys.
 *
 * `NEXT_PUBLIC_DISABLE_REALTIME` is deliberately the *same* switch Supabase
 * reads. Degradation is a property of the deployment, not of a vendor, so
 * flipping it has to produce the same UI on every provider that honours it —
 * otherwise the fallback path only ever gets exercised on one backend, which
 * is how it rots.
 */
export function mockConfigFromEnv(env: EnvSource): ProviderConfigMap['mock'] {
  return {
    ...(env['NEXT_PUBLIC_DISABLE_REALTIME'] === 'true' ? { disableRealtime: true } : {}),
    ...(env['NEXT_PUBLIC_MOCK_LATENCY_MS']
      ? { latencyMs: Number(env['NEXT_PUBLIC_MOCK_LATENCY_MS']) }
      : {}),
  }
}

/** Build a Firebase config from conventional env keys. */
export function firebaseConfigFromEnv(env: EnvSource): ProviderConfigMap['firebase'] {
  return {
    apiKey: env['NEXT_PUBLIC_FIREBASE_API_KEY'] ?? '',
    authDomain: env['NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN'] ?? '',
    projectId: env['NEXT_PUBLIC_FIREBASE_PROJECT_ID'] ?? '',
    storageBucket: env['NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'] ?? '',
    appId: env['NEXT_PUBLIC_FIREBASE_APP_ID'] ?? '',
  }
}

/**
 * Config for exactly the provider that is selected.
 *
 * Only the chosen branch is evaluated, so an app running on Spring Cloud is
 * never asked for `NEXT_PUBLIC_SUPABASE_URL`.
 */
export function providerConfigFromEnv(
  provider: ServiceProviderName,
  env: EnvSource
): Partial<ProviderConfigMap> {
  switch (provider) {
    case 'supabase':
      return { supabase: supabaseConfigFromEnv(env) }
    case 'selfhosted':
      return { selfhosted: selfhostedConfigFromEnv(env) }
    case 'firebase':
      return { firebase: firebaseConfigFromEnv(env) }
    case 'mock':
      return { mock: mockConfigFromEnv(env) }
  }
}
