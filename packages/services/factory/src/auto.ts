/**
 * Batteries-included entry point.
 *
 * Importing this module registers all four providers as a side effect, which
 * is what makes `SERVICE_PROVIDER=selfhosted` work without touching code.
 *
 * The side effect is declared in `package.json` (`"sideEffects"`), so bundlers
 * keep it instead of tree-shaking the registration away — the classic failure
 * mode of registry patterns.
 *
 * Cost: every provider package enters the module graph. Today that means one
 * real SDK (`@supabase/supabase-js`); the others are dependency-free. If that
 * is not acceptable, import `@aikitr/services` plus the single provider entry
 * you need and pass an explicit `registry`.
 */
import { firebaseProvider } from './providers/firebase'
import { mockProvider } from './providers/mock'
import { selfhostedProvider } from './providers/selfhosted'
import { supabaseProvider } from './providers/supabase'
import { registerProviders } from './registry'

registerProviders(supabaseProvider, selfhostedProvider, firebaseProvider, mockProvider)

export const ALL_PROVIDERS = [
  supabaseProvider,
  selfhostedProvider,
  firebaseProvider,
  mockProvider,
] as const

export { firebaseProvider, mockProvider, selfhostedProvider, supabaseProvider }

export * from './index'
