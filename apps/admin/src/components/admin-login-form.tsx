'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useAuth } from '@aikitr/auth'
import { isServiceError } from '@aikitr/services-core'
import {
  applyFieldViolations,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from '@aikitr/ui'
import { useTranslations } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

const schema = z.object({
  email: z.string().min(1).email(),
  password: z.string().min(1),
})

type LoginValues = z.infer<typeof schema>

/**
 * Sign-in for operators.
 *
 * `useAuth().login` resolves to Supabase's `signInWithPassword`, a POST to
 * `/auth/login` on Spring, or the in-memory mock — identical call site, and an
 * identical `ServiceError` on failure. That is the whole reason this form does
 * not import anything backend-shaped.
 */
export function AdminLoginForm() {
  const t = useTranslations('login')
  const router = useRouter()
  const searchParams = useSearchParams()
  const { login } = useAuth()
  const [failure, setFailure] = React.useState<unknown>(null)

  const form = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(null)
    try {
      await login(values)
      // `next` is validated to be a same-origin path: an open redirect on an
      // admin login page is a gift to phishing.
      const next = searchParams.get('next')
      router.replace(next?.startsWith('/') && !next.startsWith('//') ? next : '/')
    } catch (error) {
      if (isServiceError(error) && error.violations?.length) {
        applyFieldViolations(form, error.violations, { focus: true })
        return
      }
      setFailure(error)
    }
  })

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('subtitle')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            {/*
              No `onRetry` here: a failed sign-in is almost always
              UNAUTHENTICATED, which `DEFAULT_ERROR_PRESENTATION` marks as
              non-retryable — the fix is different credentials, not another
              attempt at the same ones. ErrorState honours that automatically.
            */}
            {failure ? <ErrorState error={failure} className="border-0 p-0 text-left" /> : null}

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t('email')}</FormLabel>
                  <FormControl>
                    <Input type="email" autoComplete="username" autoFocus {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t('password')}</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="current-password" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
              {t('submit')}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
