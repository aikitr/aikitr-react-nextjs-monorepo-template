/**
 * @aikitr/types — the shared domain vocabulary of the platform.
 *
 * Layer 0: depends on nothing. Every other package speaks these types.
 * Rule: no runtime code beyond `as const` literal unions, and never `any`.
 */
export * from './common'
export * from './user'
export * from './auth'
export * from './permission'
export * from './tenant'
export * from './order'
export * from './storage'
export * from './notification'
export * from './payment'
