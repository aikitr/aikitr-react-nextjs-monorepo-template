import { describe, expect, it } from 'vitest'

import {
  hasErrorCode,
  isServiceError,
  ServiceError,
  SERVICE_ERROR_CODES,
  type ServiceErrorCode,
} from '../errors'

describe('SERVICE_ERROR_CODES', () => {
  it('is the closed vocabulary the UI switches on', () => {
    // If a code is added or removed, every `switch (error.code)` in the UI has
    // to be revisited. Pinning the list here makes that a deliberate act.
    expect([...SERVICE_ERROR_CODES]).toEqual([
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'NOT_FOUND',
      'CONFLICT',
      'VALIDATION_FAILED',
      'RATE_LIMITED',
      'QUOTA_EXCEEDED',
      'PROVIDER_UNAVAILABLE',
      'NOT_IMPLEMENTED',
      'CANCELLED',
      'UNKNOWN',
    ])
  })

  it('contains no duplicates', () => {
    expect(new Set(SERVICE_ERROR_CODES).size).toBe(SERVICE_ERROR_CODES.length)
  })
})

describe('ServiceError', () => {
  it('is a real Error with a stable name, so logs and Sentry group correctly', () => {
    const error = new ServiceError({ code: 'UNKNOWN', message: 'boom' })
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('ServiceError')
    expect(error.message).toBe('boom')
    expect(error.stack).toBeTruthy()
  })

  it('defaults the optional collections so callers never guard for undefined', () => {
    const error = new ServiceError({ code: 'CONFLICT', message: 'taken' })
    expect(error.violations).toEqual([])
    expect(error.details).toEqual({})
    expect(error.provider).toBeUndefined()
    expect(error.requestId).toBeUndefined()
  })

  it('forwards the cause only when one was supplied', () => {
    const cause = new Error('socket hang up')
    expect(new ServiceError({ code: 'UNKNOWN', message: 'x', cause }).cause).toBe(cause)
    // `{ cause: undefined }` would still define the property; it must not.
    expect('cause' in new ServiceError({ code: 'UNKNOWN', message: 'x' })).toBe(false)
  })

  it('carries provider, requestId and details through untouched', () => {
    const error = new ServiceError({
      code: 'RATE_LIMITED',
      message: 'slow down',
      provider: 'spring',
      requestId: 'req-42',
      details: { retryAfterSeconds: 30 },
    })
    expect(error.provider).toBe('spring')
    expect(error.requestId).toBe('req-42')
    expect(error.details).toEqual({ retryAfterSeconds: 30 })
  })
})

describe('ServiceError.isRetryable', () => {
  const retryable: ServiceErrorCode[] = ['PROVIDER_UNAVAILABLE', 'RATE_LIMITED', 'UNKNOWN']

  it.each(retryable)('%s is retryable', (code) => {
    expect(new ServiceError({ code, message: 'x' }).isRetryable).toBe(true)
  })

  it.each(SERVICE_ERROR_CODES.filter((code) => !retryable.includes(code)))(
    '%s is not retryable',
    (code) => {
      expect(new ServiceError({ code, message: 'x' }).isRetryable).toBe(false)
    }
  )
})

describe('ServiceError.requiresAuthentication', () => {
  it('is true only for UNAUTHENTICATED — FORBIDDEN must not bounce to sign-in', () => {
    expect(ServiceError.unauthenticated().requiresAuthentication).toBe(true)
    expect(ServiceError.forbidden().requiresAuthentication).toBe(false)
  })
})

describe('ServiceError.toJSON', () => {
  it('omits details and cause so logging an error cannot leak provider internals', () => {
    const error = new ServiceError({
      code: 'FORBIDDEN',
      message: 'nope',
      provider: 'spring',
      requestId: 'req-7',
      details: { internalToken: 'super-secret' },
      cause: new Error('inner'),
    })

    const serialized = JSON.parse(JSON.stringify(error)) as Record<string, unknown>

    expect(serialized).toEqual({
      name: 'ServiceError',
      code: 'FORBIDDEN',
      message: 'nope',
      provider: 'spring',
      violations: [],
      requestId: 'req-7',
    })
    expect(JSON.stringify(error)).not.toContain('super-secret')
  })
})

describe('ServiceError factories', () => {
  it('unauthenticated / forbidden carry sensible defaults and the provider', () => {
    expect(ServiceError.unauthenticated().code).toBe('UNAUTHENTICATED')
    expect(ServiceError.unauthenticated('nope', 'spring').provider).toBe('spring')
    expect(ServiceError.forbidden().code).toBe('FORBIDDEN')
  })

  it('notFound names the resource in the message', () => {
    const error = ServiceError.notFound('User', 'spring')
    expect(error.code).toBe('NOT_FOUND')
    expect(error.message).toBe('User was not found.')
    expect(error.provider).toBe('spring')
  })

  it('validation surfaces the first violation as the headline message', () => {
    const error = ServiceError.validation([
      { field: 'email', message: 'Email is already taken.' },
      { field: 'name', message: 'Name is required.' },
    ])
    expect(error.code).toBe('VALIDATION_FAILED')
    expect(error.message).toBe('Email is already taken.')
    expect(error.violations).toHaveLength(2)
  })

  it('validation falls back to a generic message when the list is empty', () => {
    expect(ServiceError.validation([]).message).toBe('Validation failed.')
  })

  it('notImplemented names the capability and degrades gracefully without a provider', () => {
    expect(ServiceError.notImplemented('payment.refund', 'spring').message).toBe(
      '"payment.refund" is not supported by the "spring" provider.'
    )
    expect(ServiceError.notImplemented('payment.refund').message).toContain('"current" provider')
  })

  it('cancelled maps to the CANCELLED code', () => {
    expect(ServiceError.cancelled('spring').code).toBe('CANCELLED')
  })
})

describe('ServiceError.from', () => {
  it('returns the same instance when it is already a ServiceError — no double wrapping', () => {
    const original = ServiceError.forbidden()
    expect(ServiceError.from(original)).toBe(original)
  })

  it('maps AbortError to CANCELLED, which is what fetch timeouts throw', () => {
    const aborted = new Error('The operation was aborted.')
    aborted.name = 'AbortError'

    const error = ServiceError.from(aborted, 'spring')
    expect(error.code).toBe('CANCELLED')
    expect(error.provider).toBe('spring')
    expect(error.cause).toBe(aborted)
  })

  it('maps any other Error to UNKNOWN while preserving the cause chain', () => {
    const network = new TypeError('Failed to fetch')
    const error = ServiceError.from(network)
    expect(error.code).toBe('UNKNOWN')
    expect(error.message).toBe('Failed to fetch')
    expect(error.cause).toBe(network)
  })

  it('stringifies non-Error throws (strings, objects, null) instead of crashing', () => {
    expect(ServiceError.from('kaboom').message).toBe('kaboom')
    expect(ServiceError.from(null).message).toBe('null')
    expect(ServiceError.from(undefined).code).toBe('UNKNOWN')
    expect(ServiceError.from({ status: 500 }).message).toBe('[object Object]')
  })
})

describe('type guards', () => {
  it('isServiceError distinguishes our errors from plain ones', () => {
    expect(isServiceError(ServiceError.cancelled())).toBe(true)
    expect(isServiceError(new Error('plain'))).toBe(false)
    expect(isServiceError('UNAUTHENTICATED')).toBe(false)
    expect(isServiceError(null)).toBe(false)
  })

  it('hasErrorCode narrows on both the type and the code', () => {
    const error = ServiceError.notFound('Tenant')
    expect(hasErrorCode(error, 'NOT_FOUND')).toBe(true)
    expect(hasErrorCode(error, 'FORBIDDEN')).toBe(false)
    // A bare Error never matches, even if its message mentions the code.
    expect(hasErrorCode(new Error('NOT_FOUND'), 'NOT_FOUND')).toBe(false)
  })
})
