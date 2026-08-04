'use client'

import { RequireAuth } from '@aikitr/auth'
import { useProfile, useUpdateProfile } from '@aikitr/hooks/query'
import { isServiceError, ServiceError } from '@aikitr/services-core'
import {
  applyFieldViolations,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  ErrorState,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Skeleton,
  Textarea,
} from '@aikitr/ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslations } from 'next-intl'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

const profileSchema = z.object({
  displayName: z.string().min(2, 'Use at least 2 characters').max(60),
  jobTitle: z.string().max(80).optional(),
  company: z.string().max(80).optional(),
  bio: z.string().max(280, 'Keep it under 280 characters').optional(),
})

type ProfileValues = z.infer<typeof profileSchema>

function ProfileFormInner() {
  const t = useTranslations('profile')
  const query = useProfile()
  const mutation = useUpdateProfile()
  const [saved, setSaved] = React.useState(false)

  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { displayName: '', jobTitle: '', company: '', bio: '' },
  })

  // `reset` (not `setValue`) so `isDirty` is measured against server state.
  const { reset } = form
  React.useEffect(() => {
    if (!query.data) return
    reset({
      displayName: query.data.displayName ?? '',
      jobTitle: query.data.jobTitle ?? '',
      company: query.data.company ?? '',
      bio: query.data.bio ?? '',
    })
  }, [query.data, reset])

  if (query.isPending) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
        </CardHeader>
        <CardContent className="space-y-4">
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-9 w-full" />
          ))}
        </CardContent>
      </Card>
    )
  }

  if (query.error) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setSaved(false)
    try {
      await mutation.mutateAsync(values)
      setSaved(true)
    } catch (error) {
      if (!isServiceError(error) || !applyFieldViolations(form, error.violations)) {
        form.setError('root', {
          type: 'server',
          message: isServiceError(error) ? error.message : 'Could not save your profile',
        })
      }
    }
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>

      <Form {...form}>
        <form onSubmit={onSubmit} noValidate>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="displayName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t('displayName')}</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="jobTitle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('jobTitle')}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="company"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('company')}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="bio"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('bio')}</FormLabel>
                  <FormControl>
                    <Textarea rows={4} {...field} />
                  </FormControl>
                  <FormDescription>{t('bioHint')}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {form.formState.errors.root ? (
              <p className="text-sm text-destructive">{form.formState.errors.root.message}</p>
            ) : null}
          </CardContent>

          <CardFooter className="mt-6 gap-3 border-t pt-6">
            <Button type="submit" loading={mutation.isPending} disabled={!form.formState.isDirty}>
              {t('save')}
            </Button>
            {saved && !form.formState.isDirty ? (
              <span className="text-sm text-success">{t('saved')}</span>
            ) : null}
          </CardFooter>
        </form>
      </Form>
    </Card>
  )
}

export function ProfileForm() {
  return (
    <RequireAuth
      loading={<Skeleton className="h-64 w-full" />}
      /**
       * A real `ServiceError` instance, not a look-alike object literal:
       * `isServiceError` is an `instanceof` check, so a plain object would
       * silently degrade to the generic UNKNOWN copy.
       */
      fallback={<ErrorState error={ServiceError.unauthenticated()} />}
    >
      <ProfileFormInner />
    </RequireAuth>
  )
}
