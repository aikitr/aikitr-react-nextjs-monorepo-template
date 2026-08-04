import { ServiceError } from '@aikitr/services-core'
import { describe, expect, it } from 'vitest'

import { toServiceError, unwrap, unwrapNullable, unwrapVoid } from '../errors'

/**
 * The Supabase → `ServiceError` translation is the single most important file
 * in this package: it is what stops an SQLSTATE from reaching a React
 * component. It is also pure, so it deserves proper unit tests rather than
 * being smoke-tested through a fake PostgREST client.
 *
 * Detection is duck-typed on purpose (the SDK keeps moving its error classes
 * between sub-packages), so these fixtures are plain objects shaped like the
 * real thing — exactly what the production code will actually receive.
 */

const postgrest = (code: string, overrides: Record<string, unknown> = {}) => ({
  code,
  message: `postgrest failure ${code}`,
  details: null,
  hint: null,
  ...overrides,
})

const authError = (message: string, status?: number) => ({
  name: 'AuthApiError',
  __isAuthError: true,
  message,
  status,
})

describe('toServiceError — PostgREST and PostgreSQL', () => {
  it.each([
    ['PGRST116', 'NOT_FOUND'],
    ['PGRST301', 'UNAUTHENTICATED'],
    ['PGRST204', 'VALIDATION_FAILED'],
    ['23502', 'VALIDATION_FAILED'],
    ['23503', 'VALIDATION_FAILED'],
    ['23505', 'CONFLICT'],
    ['42501', 'FORBIDDEN'],
    ['42P01', 'PROVIDER_UNAVAILABLE'],
    ['57014', 'CANCELLED'],
  ])('maps SQLSTATE %s to %s', (sqlState, expected) => {
    const error = toServiceError(postgrest(sqlState), 'users.list')
    expect(error.code).toBe(expected)
    expect(error.provider).toBe('supabase')
    expect(error.details?.['sqlState']).toBe(sqlState)
  })

  it('falls through to UNKNOWN rather than guessing', () => {
    // An unmapped code becoming UNKNOWN is a visible bug report.
    // A clever regex silently mislabelling it is not.
    expect(toServiceError(postgrest('XX000'), 'users.list').code).toBe('UNKNOWN')
  })

  it('turns a unique violation into a bindable field error', () => {
    const error = toServiceError(
      postgrest('23505', { details: 'Key (slug)=(acme) already exists.' }),
      'tenants.insert'
    )

    expect(error.code).toBe('CONFLICT')
    expect(error.violations).toEqual([{ field: 'slug', message: 'This slug is already taken.' }])
  })

  it('does not invent violations when the details string is unparseable', () => {
    expect(toServiceError(postgrest('23505', { details: 'nope' }), 'x').violations).toEqual([])
  })
})

describe('toServiceError — auth', () => {
  it('reads the human message before falling back to the status code', () => {
    // Supabase returns 400 for bad credentials, which would otherwise be
    // mislabelled as a validation failure and render the wrong UI.
    const error = toServiceError(authError('Invalid login credentials', 400), 'auth.login')
    expect(error.code).toBe('UNAUTHENTICATED')
    // The original wording survives, so the login form can show it verbatim.
    expect(error.message).toBe('Invalid login credentials')
  })

  it.each([
    ['Email not confirmed', 400, 'FORBIDDEN'],
    ['User already registered', 400, 'CONFLICT'],
    ['Password should be at least 8 characters', 422, 'VALIDATION_FAILED'],
    ['Something odd', 429, 'RATE_LIMITED'],
    ['Something odd', 503, 'PROVIDER_UNAVAILABLE'],
  ])('maps "%s" (%i) to %s', (message, status, expected) => {
    expect(toServiceError(authError(message, status), 'auth.login').code).toBe(expected)
  })

  it('recognises auth errors by name when the private flag is missing', () => {
    const legacy = { name: 'AuthRetryableFetchError', message: 'network', status: 503 }
    expect(toServiceError(legacy, 'auth.login').code).toBe('PROVIDER_UNAVAILABLE')
  })
})

describe('toServiceError — storage and cancellation', () => {
  it('maps storage 404/403', () => {
    const missing = { name: 'StorageApiError', message: 'Not found', statusCode: '404' }
    const denied = { name: 'StorageApiError', message: 'Denied', statusCode: 403 }

    expect(toServiceError(missing, 'storage.download').code).toBe('NOT_FOUND')
    expect(toServiceError(denied, 'storage.download').code).toBe('FORBIDDEN')
  })

  it('maps an AbortError to CANCELLED', () => {
    const aborted = Object.assign(new Error('aborted'), { name: 'AbortError' })
    expect(toServiceError(aborted, 'users.list').code).toBe('CANCELLED')
  })

  it('passes an existing ServiceError straight through', () => {
    const original = ServiceError.forbidden('nope', 'supabase')
    expect(toServiceError(original, 'x')).toBe(original)
  })

  it('never lets an unrecognised throwable escape untranslated', () => {
    const error = toServiceError('a bare string', 'users.list')
    expect(error).toBeInstanceOf(ServiceError)
    expect(error.provider).toBe('supabase')
    expect(error.details?.['operation']).toBe('users.list')
  })
})

describe('envelope unwrapping', () => {
  it('unwrap throws NOT_FOUND when Supabase returns a null row without an error', () => {
    // The classic Supabase footgun: `.single()` on zero rows can yield
    // `{ data: null, error: null }` depending on the call shape.
    const error = (() => {
      try {
        unwrap({ data: null, error: null }, 'users.getById')
        return null
      } catch (caught) {
        return caught as ServiceError
      }
    })()

    expect(error?.code).toBe('NOT_FOUND')
  })

  it('unwrapNullable treats null as a legitimate answer', () => {
    expect(unwrapNullable({ data: null, error: null }, 'auth.getSession')).toBeNull()
  })

  it('all three unwrappers translate the error branch', () => {
    const envelope = { data: null, error: postgrest('42501') }

    expect(() => unwrap(envelope, 'a')).toThrowError(ServiceError)
    expect(() => unwrapNullable(envelope, 'b')).toThrowError(ServiceError)
    expect(() => unwrapVoid(envelope, 'c')).toThrowError(ServiceError)
  })
})
