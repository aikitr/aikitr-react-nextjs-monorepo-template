import { defineConfig, devices } from '@playwright/test'

const PORT = 3002
const baseURL = process.env['E2E_BASE_URL'] ?? `http://127.0.0.1:${PORT}`

/**
 * E2E targets the single, pinned Spring Cloud backend.
 *
 * The Spring provider reports `capabilities.realtime === true` (Server-Sent
 * Events), so the dashboard renders the live shell. E2E therefore needs a running
 * Spring Cloud gateway (or a WireMock / MSW stub) at `NEXT_PUBLIC_API_BASE_URL`.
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
        env: {
          NEXT_PUBLIC_API_BASE_URL:
            process.env['NEXT_PUBLIC_API_BASE_URL'] ?? 'http://127.0.0.1:8080',
        },
      },
})
