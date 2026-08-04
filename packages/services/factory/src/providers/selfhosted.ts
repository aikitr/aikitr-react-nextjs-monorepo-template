import { createSelfhostedServices } from '@aikitr/services-selfhosted'

import { defineProvider } from '../registry'

export const selfhostedProvider = defineProvider({
  name: 'selfhosted',
  create: createSelfhostedServices,
})

export type { SelfhostedProviderConfig } from '@aikitr/services-selfhosted'
export { createBrowserTokenStore, createMemoryTokenStore } from '@aikitr/services-selfhosted'
