import { Spinner } from '@aikitr/ui'

/**
 * Route-segment loading fallback for the localized portal. Next.js streams
 * this while the segment's Suspense boundary is pending.
 */
export default function PortalLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Spinner size="lg" />
    </div>
  )
}
