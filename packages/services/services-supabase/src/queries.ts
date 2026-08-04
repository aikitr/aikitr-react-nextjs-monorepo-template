import { TABLES, type ProfileRow } from '@aikitr/database'
import type { RequestContext } from '@aikitr/services-core'

import type { TypedSupabaseClient } from './client'
import { toServiceError } from './errors'

/**
 * Small query helpers shared by several services in this package.
 * Deliberately not exported from `index.ts` — they are provider internals.
 */

/**
 * Any PostgREST builder.
 *
 * `abortSignal` is **optional** on purpose: the terminal `.single()` /
 * `.maybeSingle()` builders return the base `PostgrestBuilder`, which no longer
 * exposes a public `abortSignal` method. We therefore only attach a
 * cancellation signal when the builder actually offers one (i.e. before the
 * terminal method is called), and otherwise pass the builder straight through.
 */
interface AbortableBuilder {
  abortSignal?: (signal: AbortSignal) => AbortableBuilder
}

export function withSignal<TBuilder extends AbortableBuilder>(
  builder: TBuilder,
  context?: RequestContext
): TBuilder {
  if (context?.signal && typeof builder.abortSignal === 'function') {
    // `abortSignal` returns the same builder type (`this`), so the cast is sound.
    return builder.abortSignal(context.signal) as TBuilder
  }
  return builder
}

/**
 * Load a profile row. Returns `null` when the row does not exist yet —
 * which is normal right after sign-up, before the `handle_new_user` trigger
 * has committed.
 *
 * The signal is attached *before* `.maybeSingle()` because the terminal builder
 * no longer exposes `abortSignal`.
 */
export async function fetchProfileRow(
  client: TypedSupabaseClient,
  userId: string,
  context?: RequestContext
): Promise<ProfileRow | null> {
  const { data, error } = await withSignal(
    client.from(TABLES.profiles).select('*').eq('id', userId),
    context
  ).maybeSingle()

  if (error) throw toServiceError(error, 'profiles.select')
  return data
}

/** The tenant the user is currently acting in, if any. */
export async function fetchCurrentTenantId(
  client: TypedSupabaseClient,
  userId: string,
  context?: RequestContext
): Promise<string | null> {
  const profile = await fetchProfileRow(client, userId, context)
  return profile?.current_tenant_id ?? null
}
