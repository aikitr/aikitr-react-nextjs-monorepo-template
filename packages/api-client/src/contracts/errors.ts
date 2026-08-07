/**
 * The error vocabulary lives in the standalone `@aikitr/errors` leaf package,
 * so code that only needs to *classify* a failure (a UI error boundary, a
 * logging middleware) can depend on it without pulling in the service
 * contracts. It is re-exported here because `ServiceError` is part of every
 * contract's signature — callers should not have to import two packages to
 * write one `catch`.
 */
export * from '@aikitr/errors'
