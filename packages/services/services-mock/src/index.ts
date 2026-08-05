import type {
  BaseProviderConfig,
  ProviderCapabilities,
  ServiceProvider,
} from '@aikitr/services-core'
import type { UserProfile } from '@aikitr/types'

import { createMockAuthService } from './auth'
import { createMockNotificationService } from './notification'
import { createMockPaymentService } from './payment'
import { createMockStorageService } from './storage'
import { createMockTenantService } from './tenant'
import { createMockUserService } from './user'
import { createMockStore, DEMO_CREDENTIALS, type MockStore } from './store'

export interface MockProviderConfig extends BaseProviderConfig {
  /** Artificial latency in ms — useful for exercising loading states in Storybook. */
  latencyMs?: number
  /** Start from a pre-populated store, e.g. a snapshot captured in a test. */
  store?: MockStore
  /**
   * Report `realtime: false` and stop delivering pushes.
   *
   * The mock is the only provider that can be made *less* capable on demand,
   * and that is precisely what makes it useful: every `if (capabilities.realtime)`
   * branch in the UI gets exercised in CI without standing up a backend that
   * happens to lack websockets.
   */
  disableRealtime?: boolean
}

const BASE_CAPABILITIES: ProviderCapabilities = {
  realtime: true,
  fileUpload: true,
  signedUrls: true,
  multiTenancy: true,
  hostedBillingPortal: false,
  oauthProviders: ['github', 'google', 'wechat'],
  rowLevelSecurity: false,
}

/**
 * In-memory provider.
 *
 * Its job is not to be a toy: it is the reference implementation of the
 * contract, the fixture for every UI test, and the reason the frontend can be
 * developed before the backend exists.
 */
export function createMockServices(
  config: MockProviderConfig = {}
): ServiceProvider<UserProfile> {
  const store = config.store ?? createMockStore()
  const latencyMs = config.latencyMs ?? 0
  const realtime = config.disableRealtime !== true

  return {
    name: 'mock',
    capabilities: { ...BASE_CAPABILITIES, realtime },
    auth: createMockAuthService(store, latencyMs),
    user: createMockUserService(store, latencyMs),
    tenant: createMockTenantService(store, latencyMs),
    storage: createMockStorageService(store, latencyMs),
    notification: createMockNotificationService(store, latencyMs, { realtime }),
    payment: createMockPaymentService(store, latencyMs),
    async dispose() {
      store.listeners.clear()
      store.session = null
    },
  }
}

export { createMockStore, DEMO_CREDENTIALS, type MockStore }
