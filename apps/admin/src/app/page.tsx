import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  PageHeader,
} from '@aikitr/ui'
import { getTranslations } from 'next-intl/server'
import type { Metadata } from 'next'

import { CapabilityMatrix } from '~/components/capability-matrix'
import { createServerServices } from '~/lib/services'

export const metadata: Metadata = { title: 'Overview' }

/**
 * Server Component.
 *
 * Reads `services.capabilities` during the render, so the page ships already
 * knowing what the backend can do — no loading state, no client round-trip.
 *
 * The interesting part is what this page proves: run it against `selfhosted`
 * and `realtime` is false; flip `NEXT_PUBLIC_SERVICE_PROVIDER` to `mock` and it
 * turns true. Nothing else in the app changes.
 */
export default async function OverviewPage() {
  const t = await getTranslations('overview')
  const services = createServerServices()
  const { name, capabilities } = services

  const degraded = !capabilities.realtime

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Badge variant={name === 'mock' ? 'warning' : 'success'} className="uppercase">
            {name}
          </Badge>
        }
      />

      {degraded ? (
        <Alert variant="warning">
          <AlertTitle>{t('degraded.title')}</AlertTitle>
          <AlertDescription>{t('degraded.description')}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('provider.title')}</CardTitle>
            <CardDescription>{t('provider.description')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label={t('provider.active')} value={name} />
            <Row
              label={t('provider.oauth')}
              value={
                capabilities.oauthProviders.length > 0
                  ? capabilities.oauthProviders.join(', ')
                  : t('provider.none')
              }
            />
            <Row
              label={t('provider.rls')}
              value={capabilities.rowLevelSecurity ? t('yes') : t('no')}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('capabilities.title')}</CardTitle>
            <CardDescription>{t('capabilities.description')}</CardDescription>
          </CardHeader>
          <CardContent>
            <CapabilityMatrix capabilities={capabilities} />
          </CardContent>
        </Card>
      </div>
    </>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}
