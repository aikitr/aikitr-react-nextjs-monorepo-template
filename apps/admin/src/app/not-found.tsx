import Link from 'next/link'
import { Button } from '@aikitr/ui'

/**
 * Rendered when `notFound()` is thrown or a route does not match. Lives under
 * the admin root layout, so the shell chrome stays in place.
 */
export default function AdminNotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-5xl font-semibold text-muted-foreground">404</p>
      <div className="space-y-1">
        <p className="text-lg font-medium">Page not found</p>
        <p className="max-w-prose text-sm text-muted-foreground">
          The page you are looking for does not exist or may have been moved.
        </p>
      </div>
      <Button asChild>
        <Link href="/">Back to overview</Link>
      </Button>
    </div>
  )
}
