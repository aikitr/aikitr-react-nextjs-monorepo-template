'use client'

import { useAuth } from '@aikitr/auth'
import { useServices } from '@aikitr/services/react'
import { isServiceError } from '@aikitr/services-core'
import type { OAuthProviderId } from '@aikitr/types'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  Label,
  Separator,
} from '@aikitr/ui'
import { useTranslations } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'

/**
 * Sign-in with capability-driven OAuth buttons.
 *
 * `capabilities.oauthProviders` is what decides which buttons render — not a
 * hard-coded list, and certainly not `if (provider === 'supabase')`. Point the
 * app at a Spring backend that only speaks GitHub and the Google button
 * disappears on its own.
 */
export function SignInForm() {
  const t = useTranslations('login')
  const router = useRouter()
  const searchParams = useSearchParams()
  const { login, loginWithOAuth } = useAuth()
  const { capabilities } = useServices()

  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [failure, setFailure] = React.useState<unknown>(null)

  const expired = searchParams.get('expired') === '1'

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitting(true)
    setFailure(null)
    try {
      await login({ email, password })
      router.replace('/')
    } catch (error) {
      setFailure(error)
    } finally {
      setSubmitting(false)
    }
  }

  const startOAuth = async (provider: OAuthProviderId) => {
    setFailure(null)
    try {
      const redirect = await loginWithOAuth({ provider })
      // Providers differ: Supabase hands back a URL to visit, Spring may have
      // already redirected. The contract normalises both into `{ url }`.
      if (redirect.url) window.location.assign(redirect.url)
    } catch (error) {
      if (isServiceError(error) && error.code === 'NOT_IMPLEMENTED') {
        setFailure(error)
        return
      }
      setFailure(error)
    }
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('subtitle')}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {expired ? (
          <Alert variant="warning">
            <AlertTitle>{t('expired.title')}</AlertTitle>
            <AlertDescription>{t('expired.description')}</AlertDescription>
          </Alert>
        ) : null}

        {failure ? <ErrorState error={failure} className="border-0 p-0 text-left" /> : null}

        <form onSubmit={onSubmit} className="space-y-3" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="email" required>
              {t('email')}
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password" required>
              {t('password')}
            </Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" loading={submitting}>
            {t('submit')}
          </Button>
        </form>

        {capabilities.oauthProviders.length > 0 ? (
          <>
            <div className="flex items-center gap-3">
              <Separator className="flex-1" />
              <span className="text-xs text-muted-foreground">{t('or')}</span>
              <Separator className="flex-1" />
            </div>

            <div className="grid gap-2">
              {capabilities.oauthProviders.map((provider) => (
                <Button
                  key={provider}
                  type="button"
                  variant="outline"
                  className="w-full capitalize"
                  onClick={() => void startOAuth(provider)}
                >
                  {t('continueWith', { provider })}
                </Button>
              ))}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}
