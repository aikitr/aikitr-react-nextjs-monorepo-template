import { createMockServices } from '@aikitr/services-mock'

import { defineProvider } from '../registry'

export const mockProvider = defineProvider({
  name: 'mock',
  create: createMockServices,
})

export type { MockProviderConfig } from '@aikitr/services-mock'
export { createMockStore, DEMO_CREDENTIALS } from '@aikitr/services-mock'
