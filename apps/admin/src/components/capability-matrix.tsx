import type { ProviderCapabilities } from '@aikitr/services-core'
import { Check, Minus } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

/**
 * Renders `services.capabilities` as a checklist.
 *
 * Importing `ProviderCapabilities` from `@aikitr/services-core` is allowed — it
 * is the *contract*, not an implementation. Importing `@aikitr/services-supabase`
 * here would be rejected by both boundary guards.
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
] as const satisfies ReadonlyArray<keyof ProviderCapabilities>

export async function CapabilityMatrix({
  capabilities,
}: {
  capabilities: ProviderCapabilities
}) {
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
