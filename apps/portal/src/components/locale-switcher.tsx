'use client'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@aikitr/ui'
import { useLocale } from 'next-intl'
import { useTransition } from 'react'

import { routing, usePathname, useRouter } from '~/i18n/routing'

const LABELS: Record<string, string> = {
  en: 'English',
  'zh-CN': '简体中文',
}

export function LocaleSwitcher() {
  const locale = useLocale()
  const router = useRouter()
  const pathname = usePathname()
  const [pending, startTransition] = useTransition()

  return (
    <Select
      value={locale}
      disabled={pending}
      onValueChange={(next) => {
        // `pathname` here is locale-free, so this preserves the current page.
        startTransition(() => {
          router.replace(pathname, { locale: next })
        })
      }}
    >
      <SelectTrigger size="sm" aria-label="Language">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {routing.locales.map((value) => (
          <SelectItem key={value} value={value}>
            {LABELS[value] ?? value}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
