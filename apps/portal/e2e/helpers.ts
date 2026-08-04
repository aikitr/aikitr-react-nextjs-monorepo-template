import { expect, type Page } from '@playwright/test'

/**
 * The mock provider's seeded account. Kept in one place so a change to
 * `packages/services/services-mock/src/store.ts` breaks one file, not twelve.
 */
export const DEMO = {
  email: 'demo@aikitr.dev',
  password: 'demo-password',
} as const

/** Sign in through the real form — no cookie injection, no API shortcuts. */
export async function signIn(page: Page, credentials = DEMO): Promise<void> {
  await page.goto('/login')

  await page.getByLabel('Email').fill(credentials.email)
  await page.getByLabel('Password').fill(credentials.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()

  // The form redirects to the profile page on success.
  await expect(page).toHaveURL(/\/profile$/)
}
