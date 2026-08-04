/**
 * Typed environment access.
 *
 * `process.env.FOO` is `string | undefined` everywhere, which invites
 * `as string` casts. These helpers fail loudly at boot instead of silently
 * at 3am in production.
 */

export type EnvSource = Record<string, string | undefined>

export class MissingEnvError extends Error {
  override readonly name = 'MissingEnvError'

  constructor(key: string) {
    super(
      `Missing required environment variable "${key}". ` +
        `Add it to your .env file — see .env.example.`
    )
  }
}

export function requireEnv(key: string, source: EnvSource = process.env): string {
  const value = source[key]
  if (value === undefined || value === '') {
    throw new MissingEnvError(key)
  }
  return value
}

export function optionalEnv(
  key: string,
  fallback: string,
  source: EnvSource = process.env
): string {
  const value = source[key]
  return value === undefined || value === '' ? fallback : value
}

export function booleanEnv(key: string, fallback = false, source: EnvSource = process.env): boolean {
  const value = source[key]
  if (value === undefined || value === '') return fallback
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase())
}

export function numberEnv(key: string, fallback: number, source: EnvSource = process.env): number {
  const value = source[key]
  if (value === undefined || value === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/** Restrict an env var to a known set of values, with a compile-time-checked result. */
export function enumEnv<const T extends readonly string[]>(
  key: string,
  allowed: T,
  fallback: T[number],
  source: EnvSource = process.env
): T[number] {
  const value = source[key]
  if (value === undefined || value === '') return fallback
  if (!allowed.includes(value)) {
    throw new Error(
      `Invalid value "${value}" for environment variable "${key}". ` +
        `Expected one of: ${allowed.join(', ')}.`
    )
  }
  return value as T[number]
}

export const isServer = typeof window === 'undefined'
export const isProduction = process.env['NODE_ENV'] === 'production'
export const isTest = process.env['NODE_ENV'] === 'test'
