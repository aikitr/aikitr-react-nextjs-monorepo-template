/**
 * @aikitr/ui — the design system.
 *
 * Layer 3: may depend on `@aikitr/types`, `@aikitr/utils` and `@aikitr/errors`
 * (the shared error vocabulary), never on `@aikitr/api-client` — a design
 * system that imports a transport is a design system you cannot reuse.
 * See `scripts/check-boundaries.mjs`.
 *
 * Import `@aikitr/ui/styles.css` once per app to pull in Tailwind and the
 * shared theme tokens.
 */
export * from './primitives'
export * from './composites'
export { cn } from './lib/cn'
