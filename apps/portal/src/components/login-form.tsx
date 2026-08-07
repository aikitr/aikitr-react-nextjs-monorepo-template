'use client'

import { useAuth } from '@aikitr/auth'
import { isServiceError } from '@aikitr/errors'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  applyFieldViolations,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  describeError,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from '@aikitr/ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { useRouter } from '~/i18n/routing'

/**
 * Schema is the single source of truth for the form's shape: RHF gets its
 * types from `z.infer`, so a renamed field is a compile error, not a runtime
 * `undefined`.
 */
const loginSchema = z.object({
  email: z.string().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

type LoginValues = z.infer<typeof loginSchema>

export function LoginForm() {
  const t = useTranslations('auth')
  const { login } = useAuth()
  const router = useRouter()
  const [formError, setFormError] = React.useState<unknown>(null)

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null)
    try {
      await login({ email: values.email, password: values.password })
      router.push('/profile')
    } catch (error) {
      /**
       * Field-level violations are bound to inputs; anything else becomes a
       * banner. Both paths read `ServiceError`, so this code is identical
       * regardless of how the Spring Security backend rejected us.
       */
      const bound = isServiceError(error) ? applyFieldViolations(form, error.violations) : false
      if (!bound) setFormError(error)
    }
  })

  const banner = formError ? describeError(formError) : null

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('signInTitle')}</CardTitle>
        <CardDescription>{t('signInSubtitle')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            {banner ? (
              <Alert variant="destructive">
                <AlertTriangle />
                <AlertTitle>{banner.title}</AlertTitle>
                <AlertDescription>{banner.description}</AlertDescription>
              </Alert>
            ) : null}

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t('email')}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      {...field}
                    />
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

            <Button type="submit" fullWidth loading={form.formState.isSubmitting}>
              {t('signIn')}
            </Button>
          </form>
        </Form>

        <p className="mt-4 text-xs text-muted-foreground">{t('mockHint')}</p>
      </CardContent>
    </Card>
  )
}
