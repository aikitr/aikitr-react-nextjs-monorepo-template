import { defineConfig } from 'vitest/config'

// Unit tests only. End-to-end specs under `e2e/` are Playwright tests and are
// run with `playwright test`, never by vitest.
export default defineConfig({
  test: {
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**', '.next/**'],
  },
})
