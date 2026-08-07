import { expect, type Page } from '@playwright/test'

/** Seeded account on the self-hosted backend. Keep it in sync with your gateway's seed data. */
export const DEMO = {
  email: 'demo@aikitr.dev',
  password: 'demo-password',
} as const

/** Sign in through the real form. No cookie injection, no API shortcuts. */
export async function signIn(page: Page, credentials = DEMO): Promise<void> {
  await page.goto('/login')

  await page.getByLabel('Email').fill(credentials.email)
  await page.getByLabel('Password').fill(credentials.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()

  await expect(page).toHaveURL(/\/(?:$|\?)/)
}
