/**
 * @aikitr/services-selfhosted — the Spring Cloud / private-deployment adapter.
 *
 * Same contract, entirely different world: JWT in a token store instead of a
 * Supabase session, Spring `Page<T>` instead of `range()`, SSE instead of
 * Postgres realtime, RFC 7807 problems instead of SQLSTATE codes.
 *
 * None of that leaks upward. Point an app at this provider instead of the
 * Supabase one and the only file that changes is the app's `.env`.
 */

import type { ProviderCapabilities, ServiceProvider } from '@aikitr/services-core'
import type { UserDTO } from './dto'

import { createSelfhostedAuthService } from './auth'
import { createSelfhostedContext, type SelfhostedProviderConfig } from './client'
import { createSelfhostedNotificationService } from './notification'
import { createSelfhostedPaymentService } from './payment'
import { createSelfhostedStorageService } from './storage'
import { createSelfhostedTenantService } from './tenant'
import { createSelfhostedUserService } from './user'

export type { SelfhostedProviderConfig } from './client'
export type { UserDTO } from './dto'
export {
  createBrowserTokenStore,
  createMemoryTokenStore,
  isExpired,
  type TokenStore,
} from './token-store'
export { toServiceError as toSelfhostedServiceError } from './errors'

const CAPABILITIES: ProviderCapabilities = {
  realtime: true, // Server-Sent Events
  fileUpload: true,
  signedUrls: true,
  multiTenancy: true,
  hostedBillingPortal: true,
  // A self-hosted gateway can front WeChat, which Supabase cannot. The UI
  // renders its login buttons from this list rather than hard-coding them.
  oauthProviders: ['github', 'google', 'wechat', 'gitlab', 'azure'],
  // Authorisation is enforced by Spring Security in the service layer,
  // not by row-level policies in the database.
  rowLevelSecurity: false,
}

export function createSelfhostedServices(config: SelfhostedProviderConfig): ServiceProvider<UserDTO> {
  if (!config.baseUrl) {
    throw new Error(
      'Selfhosted provider requires `baseUrl`. Check NEXT_PUBLIC_API_BASE_URL in your .env.'
    )
  }

  const context = createSelfhostedContext(config)

  return {
    name: 'selfhosted',
    capabilities: CAPABILITIES,

    auth: createSelfhostedAuthService(context),
    user: createSelfhostedUserService(context),
    tenant: createSelfhostedTenantService(context),
    storage: createSelfhostedStorageService(context),
    notification: createSelfhostedNotificationService(context),
    payment: createSelfhostedPaymentService(context),

    async dispose() {
      context.tokens.set(null)
    },
  }
}
