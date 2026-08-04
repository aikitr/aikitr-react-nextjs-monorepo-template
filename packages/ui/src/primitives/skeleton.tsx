import * as React from 'react'

import { cn } from '../lib/cn'

/**
 * Loading placeholder. Pair with TanStack Query's `isPending` rather than
 * gating on `data === undefined`, so refetches don't flash the skeleton.
 */
export function Skeleton({ className, ...props }: React.ComponentPropsWithoutRef<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn('animate-pulse rounded-md bg-muted', className)}
      {...props}
    />
  )
}
