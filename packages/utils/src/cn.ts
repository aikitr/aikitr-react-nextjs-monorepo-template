import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Merge Tailwind class names, resolving conflicts in favour of the last one.
 * `cn('p-2', condition && 'p-4')` → `'p-4'`
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
