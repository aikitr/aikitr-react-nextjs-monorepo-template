'use client'

import { useServices } from '@aikitr/auth'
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
 * That single branch is the difference between an app that assumes push delivery
 * and one that feature-detects it. The self-hosted provider reports
 * `realtime: true` (Server-Sent Events); if a future provider lacks push, this
 * badge flips to "Polling" and the feeds fall back to interval refetch — silent
 * staleness is the failure mode users cannot debug.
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
