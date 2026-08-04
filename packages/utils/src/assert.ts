/**
 * Runtime assertions that also narrow types — the honest alternative to `as`.
 */

export class InvariantError extends Error {
  override readonly name = 'InvariantError'

  constructor(message: string) {
    super(message)
  }
}

/** Throw when `condition` is falsy. Narrows the condition for TypeScript. */
export function invariant(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new InvariantError(message)
  }
}

/** Assert a value is neither null nor undefined and return it. */
export function assertDefined<T>(value: T | null | undefined, message: string): T {
  if (value === null || value === undefined) {
    throw new InvariantError(message)
  }
  return value
}

/**
 * Compile-time exhaustiveness guard for switch statements.
 * If a new union member is added and not handled, this fails to type-check.
 */
export function assertNever(value: never, message = 'Unexpected value'): never {
  throw new InvariantError(`${message}: ${JSON.stringify(value)}`)
}

export function isDefined<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
