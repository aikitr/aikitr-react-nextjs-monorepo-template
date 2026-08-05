import { Spinner } from '@aikitr/ui'

/**
 * Route-segment loading fallback. Next.js streams this while the segment's
 * Suspense boundary is pending (e.g. a slow server Component or a navigation).
 */
export default function AdminLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Spinner size="lg" />
    </div>
  )
}
