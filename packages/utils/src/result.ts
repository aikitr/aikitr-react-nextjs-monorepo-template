/**
 * A small Result type.
 *
 * Services throw typed `ServiceError`s (that plays best with TanStack Query),
 * but at UI boundaries — server actions, form submits — it is often nicer to
 * return a value than to unwind the stack. Use `tryCatch` there.
 */

export interface Ok<T> {
  ok: true
  data: T
}

export interface Err<E> {
  ok: false
  error: E
}

export type Result<T, E = Error> = Ok<T> | Err<E>

export function ok<T>(data: T): Ok<T> {
  return { ok: true, data }
}

export function err<E>(error: E): Err<E> {
  return { ok: false, error }
}

export function isOk<T, E>(result: Result<T, E>): result is Ok<T> {
  return result.ok
}

export function isErr<T, E>(result: Result<T, E>): result is Err<E> {
  return !result.ok
}

/** Run an async function and capture the failure instead of throwing. */
export async function tryCatch<T, E = Error>(
  fn: () => Promise<T>,
  mapError: (error: unknown) => E = (error) => error as E
): Promise<Result<T, E>> {
  try {
    return ok(await fn())
  } catch (error) {
    return err(mapError(error))
  }
}

/** Unwrap or throw. Use only where a failure genuinely is unrecoverable. */
export function unwrap<T, E>(result: Result<T, E>): T {
  if (result.ok) return result.data
  throw result.error instanceof Error ? result.error : new Error(String(result.error))
}

export function unwrapOr<T, E>(result: Result<T, E>, fallback: T): T {
  return result.ok ? result.data : fallback
}
