/**
 * @aikitr/services-supabase — the Supabase adapter.
 *
 * This package is one of the very few places in the monorepo allowed to
 * `import '@supabase/supabase-js'`. Everything it exports is shaped by
 * `@aikitr/services-core`, so the application above it cannot tell Supabase
 * apart from Spring Cloud.
 *
 * If this file were deleted and `services-selfhosted` swapped in, not one
 * component, hook or page would need to change.
 */

import type { ProviderCapabilities, ServiceProvider } from '@aikitr/services-core'
import type { Plan, UserProfile } from '@aikitr/types'

import { createSupabaseAuthService } from './auth'
import { createSupabaseClient, SUPABASE_PROVIDER_NAME, type SupabaseProviderConfig } from './client'
import { createSupabaseNotificationService } from './notification'
import { createSupabasePaymentService } from './payment'
import { createSupabaseStorageService } from './storage'
import { createSupabaseTenantService } from './tenant'
import { createSupabaseUserService } from './user'

export type { SupabaseProviderConfig, TypedSupabaseClient } from './client'
export { toServiceError as toSupabaseServiceError } from './errors'

/** Static plan catalogue. Override through `config.plans` per deployment. */
const DEFAULT_PLANS: Plan[] = [
  {
    id: 'plan_free',
    name: 'Free',
    tier: 'free',
    price: { amountInMinorUnits: 0, currency: 'CNY' },
    interval: 'month',
    features: ['3 seats', 'Community support'],
    seatsIncluded: 3,
  },
  {
    id: 'plan_pro',
    name: 'Pro',
    tier: 'pro',
    price: { amountInMinorUnits: 19900, currency: 'CNY' },
    interval: 'month',
    features: ['50 seats', 'Priority support', 'Audit log'],
    seatsIncluded: 50,
  },
]

function capabilitiesFor(config: SupabaseProviderConfig): ProviderCapabilities {
  return {
    realtime: !config.disableRealtime,
    fileUpload: true,
    signedUrls: true,
    multiTenancy: true,
    // Billing is an Edge Function here, not a hosted portal we can link to.
    hostedBillingPortal: false,
    // No WeChat: Supabase has no first-party provider for it.
    oauthProviders: ['github', 'google', 'gitlab', 'azure', 'apple'],
    rowLevelSecurity: true,
  }
}

export interface SupabaseServicesConfig extends SupabaseProviderConfig {
  plans?: Plan[]
}

export function createSupabaseServices(
  config: SupabaseServicesConfig
): ServiceProvider<UserProfile> {
  const client = createSupabaseClient(config)

  return {
    name: SUPABASE_PROVIDER_NAME,
    capabilities: capabilitiesFor(config),

    auth: createSupabaseAuthService(client, config),
    user: createSupabaseUserService(client),
    tenant: createSupabaseTenantService(client),
    storage: createSupabaseStorageService(client, config),
    notification: createSupabaseNotificationService(client, config),
    payment: createSupabasePaymentService(client, config.plans ?? DEFAULT_PLANS),

    async dispose() {
      // Realtime holds a websocket open; leaking it across a hot reload is
      // how you end up with 40 subscriptions and duplicated toasts.
      await client.removeAllChannels()
    },
  }
}
