import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@aikitr/ui'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { createServerServices } from '~/lib/services'

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('home')

  /**
   * Fresh instance per request — never a module singleton on the server.
   * We only read `capabilities`, which is static metadata, but the rule holds.
   */
  const services = createServerServices()
  const { name, capabilities } = services

  const features: Array<{ key: keyof typeof capabilities; label: string }> = [
    { key: 'realtime', label: 'Realtime' },
    { key: 'fileUpload', label: 'File upload' },
    { key: 'signedUrls', label: 'Signed URLs' },
    { key: 'multiTenancy', label: 'Multi-tenancy' },
    { key: 'hostedBillingPortal', label: 'Hosted billing' },
    { key: 'rowLevelSecurity', label: 'Row-level security' },
  ]

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-12">
      <section className="space-y-3">
        <h1 className="text-4xl font-semibold tracking-tight text-balance">{t('title')}</h1>
        <p className="max-w-2xl text-lg text-muted-foreground">{t('subtitle')}</p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {t('activeProvider')}
            <Badge variant="secondary">{name}</Badge>
          </CardTitle>
          <CardDescription>{t('providerHint')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {features.map((feature) => (
            <Badge
              key={feature.key}
              variant={capabilities[feature.key] ? 'success' : 'outline'}
              title={
                capabilities[feature.key]
                  ? 'Supported by the active provider'
                  : 'Not supported — UI should degrade gracefully'
              }
            >
              {feature.label}
            </Badge>
          ))}
          {capabilities.oauthProviders.length > 0 ? (
            <Badge variant="outline">OAuth: {capabilities.oauthProviders.join(', ')}</Badge>
          ) : null}
        </CardContent>
      </Card>

      <section className="grid gap-4 sm:grid-cols-3">
        {(['adapter', 'boundaries', 'swap'] as const).map((key) => (
          <Card key={key}>
            <CardHeader>
              <CardTitle className="text-base">{t(`pillars.${key}.title`)}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {t(`pillars.${key}.body`)}
            </CardContent>
          </Card>
        ))}
      </section>
    </div>
  )
}
