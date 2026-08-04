import { getRequestConfig } from 'next-intl/server'

/**
 * Single-locale, like `apps/admin` — the dashboard is behind a login and its
 * audience is fixed. `apps/portal` is the app that demonstrates full
 * `[locale]`-segment routing; see its `src/i18n/routing.ts` to copy the pattern.
 */
export const DASHBOARD_LOCALE = 'en'

export default getRequestConfig(async () => ({
  locale: DASHBOARD_LOCALE,
  messages: (await import(`../../messages/${DASHBOARD_LOCALE}.json`)).default,
}))
