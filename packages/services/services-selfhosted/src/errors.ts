import { isHttpError, type HttpError } from '@aikitr/api-client'
import { ServiceError, type FieldViolation, type ServiceErrorCode } from '@aikitr/services-core'

export const SELFHOSTED_PROVIDER_NAME = 'selfhosted'

/**
 * Spring → `ServiceError` translation.
 *
 * Two body shapes are supported, because both are common in the wild:
 *
 *  1. RFC 7807 `ProblemDetail` — what `spring-boot-starter-web` 3.x returns
 *     out of the box, plus a non-standard `errors` array from
 *     `MethodArgumentNotValidException` handlers.
 *  2. The `{ code, message, data }` envelope that most Chinese Spring Cloud
 *     gateways use, where HTTP is always 200 and the real status is in `code`.
 *
 * Supporting both here means no service method ever has to care.
 */

interface ProblemDetailBody {
  title?: string
  detail?: string
  status?: number
  instance?: string
  code?: string
  message?: string
  traceId?: string
  requestId?: string
  errors?: Array<{ field?: string; defaultMessage?: string; message?: string }>
  violations?: Array<{ field?: string; message?: string }>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function asProblemDetail(body: unknown): ProblemDetailBody | null {
  return isRecord(body) ? (body as ProblemDetailBody) : null
}

const STATUS_MAP: Record<number, ServiceErrorCode> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  402: 'QUOTA_EXCEEDED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'NOT_IMPLEMENTED',
  408: 'PROVIDER_UNAVAILABLE',
  409: 'CONFLICT',
  410: 'NOT_FOUND',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
  501: 'NOT_IMPLEMENTED',
  502: 'PROVIDER_UNAVAILABLE',
  503: 'PROVIDER_UNAVAILABLE',
  504: 'PROVIDER_UNAVAILABLE',
}

/**
 * Business codes agreed with the backend team.
 *
 * Keep this table small and explicit: an unmapped code becoming `UNKNOWN` is a
 * visible bug report, whereas a clever regex silently mislabelling errors is not.
 */
const BUSINESS_CODE_MAP: Record<string, ServiceErrorCode> = {
  AUTH_INVALID_CREDENTIALS: 'UNAUTHENTICATED',
  AUTH_TOKEN_EXPIRED: 'UNAUTHENTICATED',
  AUTH_MFA_REQUIRED: 'FORBIDDEN',
  USER_NOT_FOUND: 'NOT_FOUND',
  USER_ALREADY_EXISTS: 'CONFLICT',
  TENANT_SEAT_LIMIT_REACHED: 'QUOTA_EXCEEDED',
  PERMISSION_DENIED: 'FORBIDDEN',
  RATE_LIMITED: 'RATE_LIMITED',
  VALIDATION_ERROR: 'VALIDATION_FAILED',
}

function extractViolations(problem: ProblemDetailBody | null): FieldViolation[] {
  if (!problem) return []

  const fromErrors = (problem.errors ?? [])
    .map((entry) => ({
      field: entry.field ?? '',
      message: entry.defaultMessage ?? entry.message ?? 'Invalid value.',
    }))
    .filter((entry) => entry.field.length > 0)

  const fromViolations = (problem.violations ?? [])
    .map((entry) => ({ field: entry.field ?? '', message: entry.message ?? 'Invalid value.' }))
    .filter((entry) => entry.field.length > 0)

  return [...fromErrors, ...fromViolations]
}

export function toServiceError(error: unknown, operation: string): ServiceError {
  if (error instanceof ServiceError) return error

  if (isHttpError(error)) {
    const problem = asProblemDetail(error.body)

    const code: ServiceErrorCode =
      (problem?.code ? BUSINESS_CODE_MAP[problem.code] : undefined) ??
      (error.status !== undefined ? STATUS_MAP[error.status] : undefined) ??
      httpKindToCode(error)

    const message =
      problem?.detail ?? problem?.message ?? problem?.title ?? defaultMessageFor(code, error)

    return new ServiceError({
      code,
      message,
      provider: SELFHOSTED_PROVIDER_NAME,
      violations: extractViolations(problem),
      requestId: error.requestId ?? problem?.traceId ?? problem?.requestId,
      cause: error,
      details: { operation, status: error.status, businessCode: problem?.code },
    })
  }

  const fallback = ServiceError.from(error, SELFHOSTED_PROVIDER_NAME)
  return new ServiceError({
    code: fallback.code,
    message: fallback.message,
    provider: SELFHOSTED_PROVIDER_NAME,
    cause: error,
    details: { operation },
  })
}

function httpKindToCode(error: HttpError): ServiceErrorCode {
  switch (error.kind) {
    case 'aborted':
      return 'CANCELLED'
    case 'timeout':
    case 'network':
    case 'server':
      return 'PROVIDER_UNAVAILABLE'
    case 'parse':
      return 'UNKNOWN'
    default:
      return 'UNKNOWN'
  }
}

function defaultMessageFor(code: ServiceErrorCode, error: HttpError): string {
  switch (code) {
    case 'UNAUTHENTICATED':
      return 'Your session has expired. Please sign in again.'
    case 'FORBIDDEN':
      return 'You do not have permission to do that.'
    case 'PROVIDER_UNAVAILABLE':
      return 'The service is temporarily unavailable. Please try again shortly.'
    default:
      return error.message
  }
}

/**
 * Wrap a transport call so that *nothing* HTTP-shaped escapes the provider.
 *
 * Every service method in this package goes through here. That is the entire
 * contract: above this line the app sees `ServiceError` and nothing else.
 */
export async function call<T>(operation: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    throw toServiceError(error, operation)
  }
}
