import type { UUID } from '@aikitr/types'

/**
 * Ambient information every service call may carry.
 *
 * It is an *optional last parameter* everywhere, so calling code stays terse
 * (`services.user.list()`) while server components and background jobs can
 * still pass a cancellation signal, a tenant scope or an explicit token.
 */
export interface RequestContext {
  /** Cancellation — TanStack Query passes its own signal straight through. */
  signal?: AbortSignal
  /** Override the tenant for this call. Defaults to the session's tenant. */
  tenantId?: UUID
  /** BCP-47 tag; providers use it for localized server-rendered content. */
  locale?: string
  /** Server-side calls that act on behalf of a user without a browser session. */
  accessToken?: string
  /** Deduplicate non-idempotent operations across retries. */
  idempotencyKey?: string
  /** Propagated to the backend for distributed tracing. */
  traceId?: string
}

export function mergeContext(
  base: RequestContext | undefined,
  override: RequestContext | undefined
): RequestContext | undefined {
  if (!base) return override
  if (!override) return base
  return { ...base, ...override }
}
