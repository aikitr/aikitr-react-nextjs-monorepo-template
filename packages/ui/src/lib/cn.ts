/**
 * Re-exported so component files import from one place.
 *
 * The implementation lives in `@aikitr/utils` because non-React code needs it
 * too, but every component in this package importing a utility package
 * directly makes the eventual extraction of `@aikitr/ui` harder than it needs
 * to be. One indirection, one thing to change.
 */
export { cn } from '@aikitr/utils'
export type { ClassValue } from 'clsx'
