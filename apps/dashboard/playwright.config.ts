import { defineConfig, devices } from '@playwright/test'

const PORT = 3002
const baseURL = process.env['E2E_BASE_URL'] ?? `http://127.0.0.1:${PORT}`

/**
 * Dashboard runs two E2E projects against the *same* specs.
 *
 * `realtime` uses the mock provider as-is (`capabilities.realtime === true`);
 * `degraded` sets `NEXT_PUBLIC_DISABLE_REALTIME` so the very same journeys run
 * with `capabilities.realtime === false`.
 *
 * That pairing is the whole argument of this app: if a spec passes in one
 * project and fails in the other, the UI has grown a dependency on push
 * delivery that it should not have. Feature detection is only credible if the
 * fallback path is exercised as often as the happy path.
 *
 * Playwright cannot vary `webServer` per project, so the degraded run is opt-in
 * via `E2E_DEGRADED=1` (CI runs the matrix; locally you pick one).
 */
const degraded = process.env['E2E_DEGRADED'] === '1'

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

  projects: [
    {
      name: degraded ? 'chromium-degraded' : 'chromium-realtime',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: process.env['E2E_BASE_URL']
    ? undefined
    : {
        command: process.env['CI'] ? 'pnpm run build && pnpm run start' : 'pnpm run dev',
        url: baseURL,
        reuseExistingServer: !process.env['CI'],
        timeout: 180_000,
        env: {
          NEXT_PUBLIC_SERVICE_PROVIDER: 'mock',
          ...(degraded ? { NEXT_PUBLIC_DISABLE_REALTIME: 'true' } : {}),
        },
      },
})
