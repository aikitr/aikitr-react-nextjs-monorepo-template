import { expect, type Page } from '@playwright/test'

/** Seeded account from `packages/services/services-mock/src/store.ts`. */
export const DEMO = {
  email: 'demo@aikitr.dev',
  password: 'demo-password',
} as const

/**
 * True when this run was started with `E2E_DEGRADED=1`.
 *
 * Specs use it to assert the *opposite* branch rather than to skip themselves.
 * A test that opts out under degradation is exactly the test you needed.
 */
export const DEGRADED = process.env['E2E_DEGRADED'] === '1'

/** Sign in through the real form. No cookie injection, no API shortcuts. */
export async function signIn(page: Page, credentials = DEMO): Promise<void> {
  await page.goto('/login')

  await page.getByLabel('Email').fill(credentials.email)
  await page.getByLabel('Password').fill(credentials.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()

  await expect(page).toHaveURL(/\/(?:$|\?)/)
}
