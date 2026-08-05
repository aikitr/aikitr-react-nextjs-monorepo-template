'use client'

import { ErrorState } from '@aikitr/ui'

/**
 * Route-segment error boundary for the localized portal.
 *
 * Placed inside `[locale]/` so it renders within the locale layout (i18n
 * provider + site chrome). Catches errors from any page under the locale and
 * shows the shared, code-aware `ErrorState`. `reset` re-renders the failed
 * segment and is wired to `onRetry`.
 */
export default function PortalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <ErrorState error={error} onRetry={reset} className="w-full max-w-md" />
    </div>
  )
}
