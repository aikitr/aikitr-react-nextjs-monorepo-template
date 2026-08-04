'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useCreateUser } from '@aikitr/hooks'
import { isServiceError } from '@aikitr/services-core'
import {
  applyFieldViolations,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  ErrorState,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from '@aikitr/ui'
import { useTranslations } from 'next-intl'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

const schema = z.object({
  email: z.string().min(1).email(),
  displayName: z.string().max(120).optional(),
  sendInvitation: z.boolean(),
})

type CreateUserValues = z.infer<typeof schema>

/**
 * Create-user form.
 *
 * Two layers of validation, on purpose:
 *
 *  1. **Zod, client-side** — instant feedback, catches typos.
 *  2. **`ServiceError.violations`, server-side** — the authority. Uniqueness,
 *     domain allow-lists and seat limits can only be checked by the backend.
 *
 * `applyFieldViolations` maps (2) back onto the exact form fields, so a Spring
 * `MethodArgumentNotValidException` and a Postgres unique-constraint violation
 * both land under the right input without a line of provider-specific code.
 */
export function CreateUserDialog({ trigger }: { trigger: React.ReactNode }) {
  const t = useTranslations('users.create')
  const [open, setOpen] = React.useState(false)
  const createUser = useCreateUser()

  const form = useForm<CreateUserValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', displayName: '', sendInvitation: true },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await createUser.mutateAsync({
        email: values.email,
        ...(values.displayName ? { displayName: values.displayName } : {}),
        sendInvitation: values.sendInvitation,
      })
      form.reset()
      setOpen(false)
    } catch (error) {
      if (isServiceError(error)) {
        applyFieldViolations(form, error.violations, { focus: true })
      }
      // Non-field failures fall through to the <ErrorState> below.
    }
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (createUser.isPending) return
        setOpen(next)
        if (!next) {
          form.reset()
          createUser.reset()
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent showCloseButton={!createUser.isPending}>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            {createUser.error && !createUser.error.violations?.length ? (
              <ErrorState error={createUser.error} className="border-0 p-0 text-left" />
            ) : null}

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t('email')}</FormLabel>
                  <FormControl>
                    <Input type="email" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="displayName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('displayName')}</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="sendInvitation"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start gap-3 space-y-0">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <div className="space-y-1">
                    <FormLabel>{t('sendInvitation')}</FormLabel>
                    <FormDescription>{t('sendInvitationHint')}</FormDescription>
                  </div>
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={createUser.isPending}
                onClick={() => setOpen(false)}
              >
                {t('cancel')}
              </Button>
              <Button type="submit" loading={createUser.isPending}>
                {t('submit')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
