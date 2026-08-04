import { Loader2 } from 'lucide-react'
import * as React from 'react'

import { cn } from '../lib/cn'

export interface SpinnerProps extends React.ComponentPropsWithoutRef<'span'> {
  /** Accessible label announced to screen readers. */
  label?: string
  size?: 'sm' | 'default' | 'lg'
}

const SIZES: Record<NonNullable<SpinnerProps['size']>, string> = {
  sm: 'size-3',
  default: 'size-4',
  lg: 'size-6',
}

export function Spinner({ className, label = 'Loading', size = 'default', ...props }: SpinnerProps) {
  return (
    <span role="status" className={cn('inline-flex items-center', className)} {...props}>
      <Loader2 className={cn('animate-spin', SIZES[size])} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  )
}
