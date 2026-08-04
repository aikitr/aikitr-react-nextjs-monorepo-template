import { ServiceError, type RequestContext } from '@aikitr/services-core'
import type { Paginated } from '@aikitr/types'
import { buildPageInfo } from '@aikitr/utils'

import { MOCK_PROVIDER_NAME } from './store'

/** Every mock method starts here: honour cancellation like a real transport. */
export function guardAborted(context?: RequestContext): void {
  if (context?.signal?.aborted) {
    throw ServiceError.cancelled(MOCK_PROVIDER_NAME)
  }
}

export async function withLatency<T>(
  value: T,
  context?: RequestContext,
  latencyMs = 0
): Promise<T> {
  guardAborted(context)
  if (latencyMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, latencyMs))
    guardAborted(context)
  }
  return value
}

export function paginate<T>(items: T[], page = 1, pageSize = 20): Paginated<T> {
  const safePage = Math.max(1, page)
  const safeSize = Math.min(Math.max(1, pageSize), 100)
  const start = (safePage - 1) * safeSize
  return {
    items: items.slice(start, start + safeSize),
    pageInfo: buildPageInfo({ page: safePage, pageSize: safeSize, total: items.length }),
  }
}

export function notFound(resource: string): ServiceError {
  return ServiceError.notFound(resource, MOCK_PROVIDER_NAME)
}

export function unauthenticated(message?: string): ServiceError {
  return ServiceError.unauthenticated(message, MOCK_PROVIDER_NAME)
}
