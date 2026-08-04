import { getRequestConfig } from 'next-intl/server'

/**
 * The admin app is single-locale on purpose.
 *
 * It is an internal back-office: the operators all read English, and paying for
 * a `[locale]` route segment (plus doubled static generation) buys nothing.
 * next-intl is still used so components keep the same `useTranslations()` API
 * as the portal — copy a component across apps and it just works.
 *
 * To add locales later: introduce `src/app/[locale]`, add `routing.ts` exactly
 * as in `apps/portal`, and swap the constant below for the resolved locale.
 */
export const ADMIN_LOCALE = 'en'

export default getRequestConfig(async () => ({
  locale: ADMIN_LOCALE,
  messages: (await import(`../../messages/${ADMIN_LOCALE}.json`)).default,
}))
