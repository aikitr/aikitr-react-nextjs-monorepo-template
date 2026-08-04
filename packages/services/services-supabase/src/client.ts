import type { Database } from '@aikitr/database'
import type { BaseProviderConfig } from '@aikitr/services-core'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/** The concretely-typed client. Every file in this package uses this alias. */
export type TypedSupabaseClient = SupabaseClient<Database, 'public'>

export interface SupabaseProviderConfig extends BaseProviderConfig {
  url: string
  /** The **anon** key. A service-role key must never reach a browser bundle. */
  anonKey: string
  /**
   * Bring your own client.
   *
   * Next.js needs different clients for browser, server component and route
   * handler (cookie handling differs). Rather than baking `@supabase/ssr` into
   * this package, the app builds the right client and hands it over — the
   * provider stays framework-agnostic.
   */
  client?: TypedSupabaseClient
  /** Physical bucket names, when they differ from our logical bucket names. */
  bucketMap?: Partial<Record<string, string>>
  /** Where OAuth providers send the browser back to. */
  authRedirectUrl?: string
  /** Disable realtime subscriptions (e.g. on the server). */
  disableRealtime?: boolean
}

export const SUPABASE_PROVIDER_NAME = 'supabase'

export function createSupabaseClient(config: SupabaseProviderConfig): TypedSupabaseClient {
  if (config.client) return config.client

  if (!config.url || !config.anonKey) {
    throw new Error(
      'Supabase provider requires `url` and `anonKey`. ' +
        'Check NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY in your .env.'
    )
  }

  return createClient<Database, 'public'>(config.url, config.anonKey, {
    auth: {
      // The app owns navigation; we return URLs instead of hijacking the window.
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true,
      flowType: 'pkce',
    },
    global: {
      headers: { 'x-application-name': 'aikitr' },
    },
  })
}
