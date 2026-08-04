'use client'

import { useServices } from '@aikitr/services/react'
import { Badge, Tooltip, TooltipContent, TooltipTrigger } from '@aikitr/ui'
import { Radio, RefreshCw } from 'lucide-react'
import { useTranslations } from 'next-intl'

/**
 * Feature detection, rendered.
 *
 * ```tsx
 * if (services.capabilities.realtime) { … }
 * ```
 *
 * That single branch is the difference between "this template supports
 * multiple backends" and "this template supports multiple backends as long as
 * they all behave like Supabase". Firebase's scaffold reports
 * `realtime: false`; Supabase reports false too when
 * `NEXT_PUBLIC_DISABLE_REALTIME=true`. In both cases the app keeps working and
 * says out loud that it is polling — silent staleness is the failure mode
 * users cannot debug.
 */
export function RealtimeIndicator() {
  const t = useTranslations('shell.realtime')
  const { capabilities, name } = useServices()

  const live = capabilities.realtime

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant={live ? 'success' : 'secondary'} className="gap-1">
          {live ? (
            <Radio className="size-3" aria-hidden="true" />
          ) : (
            <RefreshCw className="size-3" aria-hidden="true" />
          )}
          {live ? t('live') : t('polling')}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        {live ? t('liveHint', { provider: name }) : t('pollingHint', { provider: name })}
      </TooltipContent>
    </Tooltip>
  )
}
