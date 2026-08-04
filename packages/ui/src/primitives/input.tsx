'use client'

import * as React from 'react'

import { cn } from '../lib/cn'

export interface InputProps extends React.ComponentPropsWithoutRef<'input'> {
  /**
   * Renders the input in an error state. Prefer wiring this from your form
   * library (`fieldState.invalid`) rather than setting it by hand.
   */
  invalid?: boolean
}

/**
 * Bare text input. Deliberately unopinionated about labels and error text —
 * `<FormField>` in `../composites/form` composes those pieces together.
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, type = 'text', invalid, 'aria-invalid': ariaInvalid, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={ariaInvalid ?? (invalid ? true : undefined)}
      className={cn(
        'flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none',
        'file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground',
        'placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
        'disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
        'aria-invalid:border-destructive aria-invalid:ring-destructive/20',
        className,
      )}
      {...props}
    />
  )
})
