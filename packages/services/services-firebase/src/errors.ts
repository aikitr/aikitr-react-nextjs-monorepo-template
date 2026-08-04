import { ServiceError, type ServiceErrorCode } from '@aikitr/services-core'

export const FIREBASE_PROVIDER_NAME = 'firebase'

/**
 * Firebase throws `FirebaseError { code: 'auth/user-not-found' }`.
 *
 * We deliberately do NOT `instanceof FirebaseError`: that would force this
 * package to import the SDK just to classify a failure, and the class has
 * moved between `firebase/app` and `@firebase/util` across releases.
 * Structural detection is both cheaper and more durable.
 */
interface FirebaseLikeError {
  code: string
  message: string
  customData?: Record<string, unknown>
}

function isFirebaseLikeError(error: unknown): error is FirebaseLikeError {
  if (typeof error !== 'object' || error === null) return false
  const candidate = error as Record<string, unknown>
  return typeof candidate['code'] === 'string' && typeof candidate['message'] === 'string'
}

/**
 * Firebase error code → platform error code.
 *
 * Keys are matched on the part after the service prefix (`auth/`, `storage/`,
 * `functions/`, `firestore/`), because the same condition is spelled
 * differently per service (`permission-denied` vs `storage/unauthorized`).
 */
const FIREBASE_CODE_MAP: Record<string, ServiceErrorCode> = {
  // --- Auth ---------------------------------------------------------------
  'invalid-credential': 'UNAUTHENTICATED',
  'invalid-email': 'VALIDATION_FAILED',
  'invalid-login-credentials': 'UNAUTHENTICATED',
  'user-not-found': 'UNAUTHENTICATED',
  'wrong-password': 'UNAUTHENTICATED',
  'user-disabled': 'FORBIDDEN',
  'email-already-in-use': 'CONFLICT',
  'weak-password': 'VALIDATION_FAILED',
  'requires-recent-login': 'UNAUTHENTICATED',
  'too-many-requests': 'RATE_LIMITED',
  'operation-not-allowed': 'NOT_IMPLEMENTED',
  'popup-closed-by-user': 'CANCELLED',
  'cancelled-popup-request': 'CANCELLED',
  'network-request-failed': 'PROVIDER_UNAVAILABLE',

  // --- Firestore ----------------------------------------------------------
  'permission-denied': 'FORBIDDEN',
  unauthenticated: 'UNAUTHENTICATED',
  'not-found': 'NOT_FOUND',
  'already-exists': 'CONFLICT',
  'failed-precondition': 'CONFLICT',
  aborted: 'CONFLICT',
  'invalid-argument': 'VALIDATION_FAILED',
  'out-of-range': 'VALIDATION_FAILED',
  'resource-exhausted': 'QUOTA_EXCEEDED',
  unavailable: 'PROVIDER_UNAVAILABLE',
  'deadline-exceeded': 'PROVIDER_UNAVAILABLE',
  internal: 'PROVIDER_UNAVAILABLE',
  unimplemented: 'NOT_IMPLEMENTED',
  cancelled: 'CANCELLED',

  // --- Cloud Storage ------------------------------------------------------
  unauthorized: 'FORBIDDEN',
  'object-not-found': 'NOT_FOUND',
  'bucket-not-found': 'NOT_FOUND',
  'quota-exceeded': 'QUOTA_EXCEEDED',
  'retry-limit-exceeded': 'PROVIDER_UNAVAILABLE',
  canceled: 'CANCELLED',
}

/** Strip the `service/` prefix Firebase puts in front of every code. */
function bareCode(code: string): string {
  const slash = code.indexOf('/')
  return slash === -1 ? code : code.slice(slash + 1)
}

/**
 * Translate any Firebase failure into the platform vocabulary.
 *
 * Exported now — before the provider itself exists — because it is the piece
 * an implementer needs first, and because it can be unit-tested without a
 * Firebase project.
 */
export function toServiceError(error: unknown, operation: string): ServiceError {
  if (error instanceof ServiceError) return error

  if (isFirebaseLikeError(error)) {
    const code = FIREBASE_CODE_MAP[bareCode(error.code)] ?? 'UNKNOWN'
    return new ServiceError({
      code,
      message: error.message,
      provider: FIREBASE_PROVIDER_NAME,
      cause: error,
      details: { operation, firebaseCode: error.code },
    })
  }

  if (error instanceof Error && error.name === 'AbortError') {
    return ServiceError.cancelled(FIREBASE_PROVIDER_NAME)
  }

  return ServiceError.from(error, FIREBASE_PROVIDER_NAME)
}

/**
 * Reject — never throw synchronously.
 *
 * Every method on the service interfaces returns a promise. A synchronous
 * throw would slip past `.catch()` and past TanStack Query's error boundary,
 * so the stub has to fail the same way a real call fails.
 */
export function unsupported(capability: string): Promise<never> {
  return Promise.reject(ServiceError.notImplemented(capability, FIREBASE_PROVIDER_NAME))
}
