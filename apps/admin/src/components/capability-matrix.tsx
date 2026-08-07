import type { Capabilities } from '@aikitr/api-client'
import { Check, Minus } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

/**
 * Renders `services.capabilities` as a checklist.
 *
 * Importing `Capabilities` from `@aikitr/api-client` is allowed — it is the
 * *contract*, not the implementation. Importing the Spring Cloud implementation
 * (`@aikitr/api-client/spring`) here would be rejected by both boundary guards.
 *
 * A Server Component with no `'use client'`: it renders once and never needs
 * interactivity, so it costs zero client JS.
 */
const KEYS = [
  'realtime',
  'fileUpload',
  'signedUrls',
  'multiTenancy',
  'hostedBillingPortal',
  'rowLevelSecurity',
] as const satisfies ReadonlyArray<keyof Capabilities>

export async function CapabilityMatrix({ capabilities }: { capabilities: Capabilities }) {
  const t = await getTranslations('capabilities')

  return (
    <ul className="space-y-2 text-sm">
      {KEYS.map((key) => {
        const enabled = capabilities[key] === true
        return (
          <li key={key} className="flex items-center gap-2">
            {enabled ? (
              <Check className="size-4 text-success" aria-hidden="true" />
            ) : (
              <Minus className="size-4 text-muted-foreground" aria-hidden="true" />
            )}
            <span className={enabled ? 'font-medium' : 'text-muted-foreground'}>{t(key)}</span>
            <span className="sr-only">{enabled ? t('supported') : t('unsupported')}</span>
          </li>
        )
      })}
    </ul>
  )
}
