'use client'

import * as ToolbarPrimitive from '@radix-ui/react-toolbar'
import { type VariantProps } from 'class-variance-authority'
import * as React from 'react'

import { cn } from '../lib/cn'

import { buttonVariants } from './button'

const Toolbar = React.forwardRef<
  React.ComponentRef<typeof ToolbarPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ToolbarPrimitive.Root>
>(function Toolbar({ className, ...props }, ref) {
  return (
    <ToolbarPrimitive.Root
      ref={ref}
      className={cn(
        'flex items-center gap-1 rounded-md border border-border bg-background p-1 shadow-xs',
        className,
      )}
      {...props}
    />
  )
})

const ToolbarButton = React.forwardRef<
  React.ComponentRef<typeof ToolbarPrimitive.Button>,
  React.ComponentPropsWithoutRef<typeof ToolbarPrimitive.Button> &
    VariantProps<typeof buttonVariants>
>(function ToolbarButton({ className, variant = 'ghost', size = 'sm', ...props }, ref) {
  return (
    <ToolbarPrimitive.Button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
})

const ToolbarSeparator = React.forwardRef<
  React.ComponentRef<typeof ToolbarPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof ToolbarPrimitive.Separator>
>(function ToolbarSeparator({ className, ...props }, ref) {
  return (
    <ToolbarPrimitive.Separator
      ref={ref}
      className={cn('mx-1 my-0.5 w-px shrink-0 bg-border', className)}
      {...props}
    />
  )
})

const ToolbarLink = React.forwardRef<
  React.ComponentRef<typeof ToolbarPrimitive.Link>,
  React.ComponentPropsWithoutRef<typeof ToolbarPrimitive.Link> &
    VariantProps<typeof buttonVariants>
>(function ToolbarLink({ className, variant = 'ghost', size = 'sm', ...props }, ref) {
  return (
    <ToolbarPrimitive.Link
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
})

export { Toolbar, ToolbarButton, ToolbarSeparator, ToolbarLink }
