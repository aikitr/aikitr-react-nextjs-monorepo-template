import { createSelfhostedServices } from '@aikitr/services-selfhosted'

import { defineProvider } from '../registry'

export const selfhostedProvider = defineProvider({
  name: 'selfhosted',
  create: createSelfhostedServices,
})

/**
 * `UserDTO` is re-exported here on purpose: it is the self-hosted backend's
 * native user shape, and an app that pins this provider needs the name to
 * register it (`declare module '@aikitr/services-core'`) without reaching past
 * `@aikitr/services` into the adapter package.
 */
export type { SelfhostedProviderConfig, UserDTO } from '@aikitr/services-selfhosted'
export { createBrowserTokenStore, createMemoryTokenStore } from '@aikitr/services-selfhosted'
