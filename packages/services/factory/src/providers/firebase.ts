import { createFirebaseServices } from '@aikitr/services-firebase'

import { defineProvider } from '../registry'

export const firebaseProvider = defineProvider({
  name: 'firebase',
  create: createFirebaseServices,
})

export type { FirebaseProviderConfig } from '@aikitr/services-firebase'
