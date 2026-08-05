import Link from 'next/link'
import { Button } from '@aikitr/ui'

/**
 * Rendered when `notFound()` is thrown or a route does not match under the
 * locale. Lives inside `[locale]/`, so the site header and footer stay in
 * place. Linking to `/` lets the locale middleware resolve the home route.
 */
export default function PortalNotFound() {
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
        <Link href="/">Back to home</Link>
      </Button>
    </div>
  )
}
