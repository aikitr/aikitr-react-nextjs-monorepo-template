/**
 * @aikitr/ui — the design system.
 *
 * Layer 6: may depend on types/utils and `@aikitr/errors` (the shared error
 * vocabulary), never on `@aikitr/services-core` or a concrete provider package.
 * See `scripts/check-boundaries.mjs`.
 *
 * Import `@aikitr/ui/styles.css` once per app to pull in Tailwind and the
 * shared theme tokens.
 */
export * from './primitives'
export * from './composites'
export { cn } from './lib/cn'
