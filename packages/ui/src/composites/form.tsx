'use client'

import { Slot } from '@radix-ui/react-slot'
import * as React from 'react'
import {
  Controller,
  FormProvider,
  useFormContext,
  useFormState,
  type ControllerProps,
  type FieldPath,
  type FieldValues,
  type UseFormReturn,
} from 'react-hook-form'

import { cn } from '../lib/cn'
import { Label } from '../primitives/label'

/**
 * React Hook Form + Zod bindings.
 *
 * The pieces here only handle *presentation* of validation state. The schema
 * itself lives next to the feature, and the server re-validates independently —
 * client validation is a UX affordance, never a security boundary.
 */

export const Form = FormProvider

interface FormFieldContextValue<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> {
  name: TName
}

const FormFieldContext = React.createContext<FormFieldContextValue | null>(null)
const FormItemContext = React.createContext<{ id: string } | null>(null)

export function FormField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({ ...props }: ControllerProps<TFieldValues, TName>) {
  const value = React.useMemo(() => ({ name: props.name }), [props.name])
  return (
    <FormFieldContext.Provider value={value as FormFieldContextValue}>
      <Controller {...props} />
    </FormFieldContext.Provider>
  )
}

export function useFormField() {
  const fieldContext = React.useContext(FormFieldContext)
  const itemContext = React.useContext(FormItemContext)
  const { getFieldState } = useFormContext()
  const formState = useFormState({ name: fieldContext?.name as string })

  if (!fieldContext) {
    throw new Error('useFormField must be used within a <FormField>')
  }
  if (!itemContext) {
    throw new Error('useFormField must be used within a <FormItem>')
  }

  const fieldState = getFieldState(fieldContext.name, formState)
  const { id } = itemContext

  return {
    id,
    name: fieldContext.name,
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`,
    ...fieldState,
  }
}

export function FormItem({ className, ...props }: React.ComponentPropsWithoutRef<'div'>) {
  const id = React.useId()
  const value = React.useMemo(() => ({ id }), [id])
  return (
    <FormItemContext.Provider value={value}>
      <div data-slot="form-item" className={cn('grid gap-2', className)} {...props} />
    </FormItemContext.Provider>
  )
}

export function FormLabel({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof Label>) {
  const { error, formItemId } = useFormField()
  return (
    <Label
      data-error={Boolean(error)}
      className={cn('data-[error=true]:text-destructive', className)}
      htmlFor={formItemId}
      {...props}
    />
  )
}

/**
 * Wires accessibility attributes onto whatever control it wraps, so `<Input>`,
 * `<Select>` and third-party controls all announce errors consistently.
 */
export function FormControl({ ...props }: React.ComponentPropsWithoutRef<typeof Slot>) {
  const { error, formItemId, formDescriptionId, formMessageId } = useFormField()
  return (
    <Slot
      id={formItemId}
      aria-describedby={error ? `${formDescriptionId} ${formMessageId}` : formDescriptionId}
      aria-invalid={Boolean(error)}
      {...props}
    />
  )
}

export function FormDescription({ className, ...props }: React.ComponentPropsWithoutRef<'p'>) {
  const { formDescriptionId } = useFormField()
  return (
    <p
      id={formDescriptionId}
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  )
}

export function FormMessage({ className, children, ...props }: React.ComponentPropsWithoutRef<'p'>) {
  const { error, formMessageId } = useFormField()
  const body = error ? String(error.message ?? '') : children
  if (!body) return null
  return (
    <p
      id={formMessageId}
      className={cn('text-sm text-destructive', className)}
      {...props}
    >
      {body}
    </p>
  )
}

export interface FieldViolationLike {
  field: string
  message: string
}

/**
 * Push backend field violations into the form.
 *
 * Providers translate their native validation payloads into
 * `ServiceError.violations`, so this works identically whether the rejection
 * came from Postgres constraints, Spring's `MethodArgumentNotValidException`,
 * or the mock provider.
 */
export function applyFieldViolations<TFieldValues extends FieldValues>(
  form: UseFormReturn<TFieldValues>,
  violations: readonly FieldViolationLike[] | undefined,
  options: { focus?: boolean } = {},
): boolean {
  if (!violations || violations.length === 0) return false
  violations.forEach((violation, index) => {
    form.setError(
      violation.field as FieldPath<TFieldValues>,
      { type: 'server', message: violation.message },
      { shouldFocus: (options.focus ?? true) && index === 0 },
    )
  })
  return true
}
