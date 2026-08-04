import { defineRouting } from 'next-intl/routing'
import { createNavigation } from 'next-intl/navigation'

export const routing = defineRouting({
  locales: ['en', 'zh-CN'],
  defaultLocale: 'en',
  // Keeps `/about` for the default locale and `/zh-CN/about` for the rest.
  localePrefix: 'as-needed',
})

export type Locale = (typeof routing.locales)[number]

/**
 * Locale-aware navigation. Import `Link` from here, never from `next/link`,
 * or you will drop the locale segment on every click.
 */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing)
