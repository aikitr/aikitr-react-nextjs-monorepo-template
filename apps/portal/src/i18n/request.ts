import { getRequestConfig } from 'next-intl/server'
import { hasLocale } from 'next-intl'

import { routing } from './routing'

// `requestLocale` is Next.js' async segment value for the `[locale]` route.
// Reading it here (instead of the deprecated `setRequestLocale` workaround in
// every page/layout) is the v4 way to provide the locale for both static and
// dynamic rendering — next-intl derives everything else from this.
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale

  return {
    locale,
    // Dynamic import keeps unused locales out of the bundle.
    messages: (await import(`../../messages/${locale}.json`)).default,
  }
})
