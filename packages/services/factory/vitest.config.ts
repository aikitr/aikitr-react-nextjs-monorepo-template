import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    // Node by default: several tests assert server-side behaviour (for example
    // that `getBrowserServices` refuses to run where `window` is undefined).
    // React tests opt into jsdom with a `@vitest-environment jsdom` docblock.
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
