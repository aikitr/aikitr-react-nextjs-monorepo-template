/**
 * The single error vocabulary of the platform.
 *
 * Every provider translates its native failure — a Supabase `PostgrestError`,
 * a Spring `ProblemDetail`, a Firebase `FirebaseError` — into one of these.
 * UI code therefore switches on `error.code`, never on a status number or an
 * SDK-specific error class. That is what makes providers swappable.
 *
 * This module is a leaf dependency: it is imported by the service layer
 * (`@aikitr/services-core` re-exports it) AND by backend-agnostic packages such
 * as `@aikitr/ui`, so that the UI kit never has to take a dependency on the
 * service contract layer.
 */

export const SERVICE_ERROR_CODES = [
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
] as const

export type ServiceErrorCode = (typeof SERVICE_ERROR_CODES)[number]

export interface FieldViolation {
  field: string
  message: string
}

export interface ServiceErrorInit {
  code: ServiceErrorCode
  message: string
  /** Name of the provider that produced the failure, for logs and telemetry. */
  provider?: string
  /** Machine-readable field errors, for form binding. */
  violations?: FieldViolation[]
  /** Correlation id from the backend, when available. */
  requestId?: string
  cause?: unknown
  /** Extra provider context. Deliberately `unknown` — callers must narrow. */
  details?: Record<string, unknown>
}

export class ServiceError extends Error {
  override readonly name = 'ServiceError'
  readonly code: ServiceErrorCode
  readonly provider: string | undefined
  readonly violations: FieldViolation[]
  readonly requestId: string | undefined
  readonly details: Record<string, unknown>

  constructor(init: ServiceErrorInit) {
    super(init.message, init.cause === undefined ? undefined : { cause: init.cause })
    this.code = init.code
    this.provider = init.provider
    this.violations = init.violations ?? []
    this.requestId = init.requestId
    this.details = init.details ?? {}
  }

  /** Whether retrying the same call could plausibly succeed. */
  get isRetryable(): boolean {
    return (
      this.code === 'PROVIDER_UNAVAILABLE' ||
      this.code === 'RATE_LIMITED' ||
      this.code === 'UNKNOWN'
    )
  }

  /** Whether the user should be redirected to sign in. */
  get requiresAuthentication(): boolean {
    return this.code === 'UNAUTHENTICATED'
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      provider: this.provider,
      violations: this.violations,
      requestId: this.requestId,
    }
  }

  static unauthenticated(message = 'You are not signed in.', provider?: string): ServiceError {
    return new ServiceError({ code: 'UNAUTHENTICATED', message, provider })
  }

  static forbidden(message = 'You do not have permission to do that.', provider?: string): ServiceError {
    return new ServiceError({ code: 'FORBIDDEN', message, provider })
  }

  static notFound(resource: string, provider?: string): ServiceError {
    return new ServiceError({ code: 'NOT_FOUND', message: `${resource} was not found.`, provider })
  }

  static validation(violations: FieldViolation[], provider?: string): ServiceError {
    return new ServiceError({
      code: 'VALIDATION_FAILED',
      message: violations[0]?.message ?? 'Validation failed.',
      violations,
      provider,
    })
  }

  static notImplemented(capability: string, provider?: string): ServiceError {
    return new ServiceError({
      code: 'NOT_IMPLEMENTED',
      message: `"${capability}" is not supported by the "${provider ?? 'current'}" provider.`,
      provider,
    })
  }

  static cancelled(provider?: string): ServiceError {
    return new ServiceError({ code: 'CANCELLED', message: 'The request was cancelled.', provider })
  }

  static from(error: unknown, provider?: string): ServiceError {
    if (error instanceof ServiceError) return error
    if (error instanceof Error) {
      return new ServiceError({
        code: error.name === 'AbortError' ? 'CANCELLED' : 'UNKNOWN',
        message: error.message,
        provider,
        cause: error,
      })
    }
    return new ServiceError({ code: 'UNKNOWN', message: String(error), provider })
  }
}

export function isServiceError(error: unknown): error is ServiceError {
  return error instanceof ServiceError
}

export function hasErrorCode(error: unknown, code: ServiceErrorCode): boolean {
  return isServiceError(error) && error.code === code
}
