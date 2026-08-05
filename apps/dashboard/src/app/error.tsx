'use client'

import { ErrorState } from '@aikitr/ui'

/**
 * Route-segment error boundary (Next.js App Router).
 *
 * Catches any error thrown while rendering a page or its children under the
 * dashboard root layout, and renders the shared, code-aware `ErrorState`. The
 * `reset` callback re-renders the failed segment — wired to `onRetry`, which
 * only shows the button for retryable error classes.
 */
export default function DashboardError({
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
