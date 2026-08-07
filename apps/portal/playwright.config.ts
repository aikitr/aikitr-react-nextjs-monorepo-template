import { defineConfig, devices } from '@playwright/test'

const PORT = 3000
const baseURL = process.env['E2E_BASE_URL'] ?? `http://127.0.0.1:${PORT}`

/**
 * E2E targets the single, pinned Spring Cloud backend.
 *
 * The composition root builds a Spring client from `NEXT_PUBLIC_API_BASE_URL`,
 * so E2E needs a running gateway (or a WireMock / MSW stub) at that URL — there is
 * no in-memory mock backend anymore. Point it via `NEXT_PUBLIC_API_BASE_URL`, or run
 * the app and tests against an already-running instance with `E2E_BASE_URL`.
 *
 * These specs assert *application* behaviour (routing, forms, i18n, error rendering),
 * which is why they go through the UI rather than the adapter. Wire-level behaviour —
 * DTO mapping, `ProblemDetail` → `ServiceError` translation, token refresh — is covered
 * by the contract suite in `packages/api-client/src/spring/__tests__/contract.test.ts`.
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
          NEXT_PUBLIC_API_BASE_URL:
            process.env['NEXT_PUBLIC_API_BASE_URL'] ?? 'http://127.0.0.1:8080',
        },
      },
})
