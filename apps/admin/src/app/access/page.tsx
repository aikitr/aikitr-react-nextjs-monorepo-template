import type { Metadata } from 'next'

import { AccessExplorer } from '~/components/access-explorer'

export const metadata: Metadata = { title: 'Access' }

export default function AccessPage() {
  return <AccessExplorer />
}
