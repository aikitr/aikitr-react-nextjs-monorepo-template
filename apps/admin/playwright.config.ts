import { defineConfig, devices } from '@playwright/test'

const PORT = 3001
const baseURL = process.env['E2E_BASE_URL'] ?? `http://127.0.0.1:${PORT}`

/**
 * Admin ships with the self-hosted provider, but E2E runs on `mock`.
 *
 * That is the point being demonstrated: the specs below never mention Spring,
 * yet they are the same journeys an operator performs against the real
 * gateway. Wire-level behaviour is covered by the self-hosted contract suite.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 2 : 0,
  workers: process.env['CI'] ? 1 : undefined,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : [['list']],

  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

  webServer: process.env['E2E_BASE_URL']
    ? undefined
    : {
        command: process.env['CI'] ? 'pnpm run build && pnpm run start' : 'pnpm run dev',
        url: baseURL,
        reuseExistingServer: !process.env['CI'],
        timeout: 180_000,
        env: { NEXT_PUBLIC_SERVICE_PROVIDER: 'mock' },
      },
})
