import { getRequestConfig } from 'next-intl/server'

import { routing } from './routing'

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale
  const locale =
    requested !== undefined && (routing.locales as readonly string[]).includes(requested)
      ? requested
      : routing.defaultLocale

  return {
    locale,
    // Dynamic import keeps unused locales out of the bundle.
    messages: (await import(`../../messages/${locale}.json`)).default as Record<string, string>,
  }
})
