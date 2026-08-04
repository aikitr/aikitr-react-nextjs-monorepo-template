'use client'

import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

import { cn } from '../lib/cn'

/**
 * Variants live in `cva` rather than in a `switch` inside the component.
 *
 * The payoff is that `VariantProps<typeof buttonVariants>` derives the prop
 * types from the same source that produces the classes — adding a variant is a
 * one-line change that the type system immediately knows about, and there is
 * no way for the two to drift.
 */
export const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md',
    'text-sm font-medium transition-[color,box-shadow,background-color]',
    'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring',
    'disabled:pointer-events-none disabled:opacity-50',
    "[&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90',
        destructive:
          'bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/30',
        outline: 'border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground',
        secondary: 'bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-8 rounded-md px-3 has-[>svg]:px-2.5',
        default: 'h-9 px-4 py-2 has-[>svg]:px-3',
        lg: 'h-10 rounded-md px-6 has-[>svg]:px-4',
        icon: 'size-9',
      },
      fullWidth: {
        true: 'w-full',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
      fullWidth: false,
    },
  }
)

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Render as the child element (`<Button asChild><Link/></Button>`). */
  asChild?: boolean
  /**
   * Shows a spinner and disables the button.
   *
   * Kept as a first-class prop instead of leaving it to each caller: the
   * width is preserved while loading, so a submitting form does not make the
   * layout jump — a small detail that nobody implements consistently by hand.
   */
  loading?: boolean
  leftIcon?: ReactNode
  rightIcon?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant,
    size,
    fullWidth,
    asChild = false,
    loading = false,
    leftIcon,
    rightIcon,
    disabled,
    children,
    ...props
  },
  ref
) {
  const Comp = asChild ? Slot : 'button'

  /**
   * `asChild` and `loading` cannot be combined: Slot forwards to exactly one
   * child, and a spinner would be a second. Rather than silently rendering
   * something wrong, ignore the spinner and keep the disabled state.
   */
  const showSpinner = loading && !asChild
  const isDisabled = disabled ?? loading

  /**
   * `disabled` is only valid on `<button>`. When rendering through Slot the
   * child is often an `<a>` (Next.js `<Link>`), where React would warn about a
   * non-boolean attribute — so we express the state with ARIA instead and let
   * the caller decide whether to block navigation.
   */
  const stateProps = asChild
    ? { 'aria-disabled': isDisabled || undefined, 'data-disabled': isDisabled || undefined }
    : { disabled: isDisabled }

  return (
    <Comp
      ref={ref}
      className={cn(buttonVariants({ variant, size, fullWidth }), className)}
      aria-busy={loading || undefined}
      data-loading={loading || undefined}
      {...stateProps}
      {...props}
    >
      {asChild ? (
        // `Slot` requires exactly one child element — the element we are
        // delegating to (e.g. a <Link>). Icons would be a second child and
        // trip Radix's "Slot failed to slot" guard, so they are omitted here.
        children
      ) : (
        <>
          {showSpinner ? <Loader2 className="animate-spin" aria-hidden /> : leftIcon}
          {children}
          {showSpinner ? null : rightIcon}
        </>
      )}
    </Comp>
  )
})
