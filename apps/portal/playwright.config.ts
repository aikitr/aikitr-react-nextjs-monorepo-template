import { defineConfig, devices } from '@playwright/test'

const PORT = 3000
const baseURL = process.env['E2E_BASE_URL'] ?? `http://127.0.0.1:${PORT}`

/**
 * E2E runs against the **mock provider**, always.
 *
 * That is a deliberate architectural statement, not a shortcut. These specs
 * assert application behaviour — routing, forms, i18n, error rendering — which
 * the adapter pattern guarantees is identical on every backend. Pointing them
 * at Supabase would test Supabase's uptime instead, and would make the suite
 * non-deterministic and slow.
 *
 * Provider-specific behaviour is covered one layer down, by the shared
 * contract suite in `packages/services/* /src/__tests__/contract.test.ts`.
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

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Kept deliberately small: one engine catches ~all application bugs.
    // Add webkit/firefox when a real cross-browser defect justifies the minutes.
  ],

  webServer: process.env['E2E_BASE_URL']
    ? undefined
    : {
        // `next dev` locally for fast feedback; a production build in CI so the
        // suite exercises the same output that ships.
        command: process.env['CI'] ? 'pnpm run build && pnpm run start' : 'pnpm run dev',
        url: baseURL,
        reuseExistingServer: !process.env['CI'],
        timeout: 180_000,
        env: {
          // The whole point: no Supabase project, no Spring backend, no secrets.
          NEXT_PUBLIC_SERVICE_PROVIDER: 'mock',
        },
      },
})
