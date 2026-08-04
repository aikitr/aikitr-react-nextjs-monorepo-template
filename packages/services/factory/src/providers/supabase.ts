import { createSupabaseServices } from '@aikitr/services-supabase'

import { defineProvider } from '../registry'

/**
 * Import this module and only `@supabase/supabase-js` is pulled in — the
 * Spring, Firebase and mock packages stay out of the graph entirely.
 */
export const supabaseProvider = defineProvider({
  name: 'supabase',
  create: createSupabaseServices,
})

export type { SupabaseProviderConfig } from '@aikitr/services-supabase'
