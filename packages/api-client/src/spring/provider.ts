import type { Capabilities, ServiceProvider } from '../contracts'
import { PROVIDER_NAME } from '../contracts'

import { createSpringAuthService } from './auth'
import { createSpringContext, type SpringProviderConfig } from './client'
import { createSpringNotificationService } from './notification'
import { createSpringPaymentService } from './payment'
import { createSpringStorageService } from './storage'
import { createSpringTenantService } from './tenant'
import { createSpringUserService } from './user'

/**
 * What this deployment of the Spring Cloud gateway supports.
 *
 * These are claims the adapter is prepared to honour, not aspirations: the
 * contract suite asserts that `realtime: true` implies a working
 * `notification.subscribe`, and the UI hides features it finds switched off.
 */
const CAPABILITIES: Capabilities = {
  realtime: true, // Server-Sent Events
  fileUpload: true,
  signedUrls: true,
  multiTenancy: true,
  hostedBillingPortal: true,
  // The gateway fronts WeChat in addition to the usual suspects. Login screens
  // render their buttons from this list rather than hard-coding them.
  oauthProviders: ['github', 'google', 'wechat', 'gitlab', 'azure'],
  // Authorisation is enforced by Spring Security in the service layer,
  // not by row-level policies in the database.
  rowLevelSecurity: false,
}

/**
 * Assemble the Spring Cloud implementation of `ServiceProvider`.
 *
 * This is the one function that knows every adapter file exists. Apps reach it
 * through `@aikitr/api-client/spring` from their composition root and nowhere
 * else — the boundary guard fails the build otherwise.
 */
export function createSpringServices(config: SpringProviderConfig): ServiceProvider {
  if (!config.baseUrl) {
    throw new Error(
      'Spring provider requires `baseUrl`. Check NEXT_PUBLIC_API_BASE_URL in your .env.'
    )
  }

  const context = createSpringContext(config)

  return {
    name: PROVIDER_NAME,
    capabilities: CAPABILITIES,

    auth: createSpringAuthService(context),
    user: createSpringUserService(context),
    tenant: createSpringTenantService(context),
    storage: createSpringStorageService(context),
    notification: createSpringNotificationService(context),
    payment: createSpringPaymentService(context),

    async dispose() {
      context.tokens.set(null)
    },
  }
}
