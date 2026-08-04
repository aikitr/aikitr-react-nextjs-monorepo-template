import { ServiceError, type ServiceErrorCode } from '@aikitr/services-core'

import { SUPABASE_PROVIDER_NAME } from './client'

/**
 * Supabase → `ServiceError` translation.
 *
 * This file is the reason the rest of the platform never sees a
 * `PostgrestError` or an SQLSTATE. Everything above the provider switches on
 * `error.code`, which is the same eleven-value vocabulary for every backend.
 *
 * Detection is *structural* rather than `instanceof`: the SDK re-exports its
 * error classes from three different sub-packages and has moved them between
 * minor versions more than once. Duck typing survives that; `instanceof` does not.
 */

interface PostgrestLikeError {
  code: string
  message: string
  details: string | null
  hint: string | null
}

interface AuthLikeError {
  name: string
  message: string
  status?: number
  code?: string
}

interface StorageLikeError {
  name: string
  message: string
  statusCode?: string | number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isPostgrestError(value: unknown): value is PostgrestLikeError {
  return (
    isRecord(value) &&
    typeof value['code'] === 'string' &&
    typeof value['message'] === 'string' &&
    'details' in value &&
    'hint' in value
  )
}

function isAuthLikeError(value: unknown): value is AuthLikeError {
  if (!isRecord(value)) return false
  if (value['__isAuthError'] === true) return true
  return typeof value['name'] === 'string' && value['name'].startsWith('Auth')
}

function isStorageLikeError(value: unknown): value is StorageLikeError {
  return isRecord(value) && typeof value['name'] === 'string' && value['name'] === 'StorageApiError'
}

function isAbortError(value: unknown): boolean {
  return isRecord(value) && value['name'] === 'AbortError'
}

/**
 * PostgreSQL SQLSTATE / PostgREST codes we care about.
 * Anything unmapped falls through to UNKNOWN, which is honest rather than wrong.
 */
const POSTGRES_CODE_MAP: Record<string, ServiceErrorCode> = {
  // PostgREST
  PGRST116: 'NOT_FOUND', // `.single()` matched zero rows
  PGRST301: 'UNAUTHENTICATED', // JWT expired / invalid
  PGRST204: 'VALIDATION_FAILED', // column not found in schema cache
  // PostgreSQL
  '23502': 'VALIDATION_FAILED', // not_null_violation
  '23503': 'VALIDATION_FAILED', // foreign_key_violation
  '23505': 'CONFLICT', // unique_violation
  '23514': 'VALIDATION_FAILED', // check_violation
  '42501': 'FORBIDDEN', // insufficient_privilege — usually an RLS policy
  '42P01': 'PROVIDER_UNAVAILABLE', // undefined_table — migrations not applied
  '53300': 'PROVIDER_UNAVAILABLE', // too_many_connections
  '57014': 'CANCELLED', // query_canceled
  P0001: 'VALIDATION_FAILED', // raise_exception from a trigger
}

function authCodeFromStatus(status: number | undefined, message: string): ServiceErrorCode {
  const normalized = message.toLowerCase()

  if (normalized.includes('invalid login credentials')) return 'UNAUTHENTICATED'
  if (normalized.includes('email not confirmed')) return 'FORBIDDEN'
  if (normalized.includes('already registered') || normalized.includes('already exists')) {
    return 'CONFLICT'
  }
  if (normalized.includes('password should be') || normalized.includes('weak password')) {
    return 'VALIDATION_FAILED'
  }

  switch (status) {
    case 400:
    case 422:
      return 'VALIDATION_FAILED'
    case 401:
      return 'UNAUTHENTICATED'
    case 403:
      return 'FORBIDDEN'
    case 404:
      return 'NOT_FOUND'
    case 409:
      return 'CONFLICT'
    case 429:
      return 'RATE_LIMITED'
    default:
      return status !== undefined && status >= 500 ? 'PROVIDER_UNAVAILABLE' : 'UNKNOWN'
  }
}

/** Turn a unique-violation into a field error the form layer can bind to. */
function violationsFromPostgrest(error: PostgrestLikeError): Array<{
  field: string
  message: string
}> {
  if (error.code !== '23505') return []
  // details looks like: `Key (slug)=(acme) already exists.`
  const match = /Key \(([^)]+)\)=/.exec(error.details ?? '')
  const field = match?.[1]
  if (!field) return []
  return [{ field, message: `This ${field.replace(/_/g, ' ')} is already taken.` }]
}

export function toServiceError(error: unknown, operation: string): ServiceError {
  if (error instanceof ServiceError) return error

  if (isAbortError(error)) {
    return ServiceError.cancelled(SUPABASE_PROVIDER_NAME)
  }

  if (isPostgrestError(error)) {
    return new ServiceError({
      code: POSTGRES_CODE_MAP[error.code] ?? 'UNKNOWN',
      message: error.message,
      provider: SUPABASE_PROVIDER_NAME,
      violations: violationsFromPostgrest(error),
      cause: error,
      details: { operation, sqlState: error.code, hint: error.hint },
    })
  }

  if (isAuthLikeError(error)) {
    return new ServiceError({
      code: authCodeFromStatus(error.status, error.message),
      message: error.message,
      provider: SUPABASE_PROVIDER_NAME,
      cause: error,
      details: { operation, authCode: error.code, status: error.status },
    })
  }

  if (isStorageLikeError(error)) {
    const status = Number(error.statusCode)
    return new ServiceError({
      code: status === 404 ? 'NOT_FOUND' : status === 403 ? 'FORBIDDEN' : 'UNKNOWN',
      message: error.message,
      provider: SUPABASE_PROVIDER_NAME,
      cause: error,
      details: { operation, statusCode: error.statusCode },
    })
  }

  const fallback = ServiceError.from(error, SUPABASE_PROVIDER_NAME)
  return new ServiceError({
    code: fallback.code,
    message: fallback.message,
    provider: SUPABASE_PROVIDER_NAME,
    cause: error,
    details: { operation },
  })
}

/**
 * Unwrap a Supabase `{ data, error }` envelope.
 *
 * Supabase returns errors instead of throwing them, which is easy to forget.
 * Routing every call through this helper makes "forgot to check `error`"
 * structurally impossible.
 */
export function unwrap<T>(
  result: { data: T; error: unknown },
  operation: string
): NonNullable<T> {
  if (result.error) throw toServiceError(result.error, operation)
  if (result.data === null || result.data === undefined) {
    throw ServiceError.notFound(operation, SUPABASE_PROVIDER_NAME)
  }
  return result.data
}

/** Same, but `null` is a legitimate answer (e.g. "no current session"). */
export function unwrapNullable<T>(
  result: { data: T; error: unknown },
  operation: string
): T | null {
  if (result.error) throw toServiceError(result.error, operation)
  return result.data ?? null
}

/** For calls that return nothing useful. */
export function unwrapVoid(result: { error: unknown }, operation: string): void {
  if (result.error) throw toServiceError(result.error, operation)
}
