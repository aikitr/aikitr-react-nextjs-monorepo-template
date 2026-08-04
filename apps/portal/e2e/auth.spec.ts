import { expect, test } from '@playwright/test'

import { DEMO, signIn } from './helpers'

test.describe('authentication', () => {
  test('signs in with the seeded account and lands on the profile', async ({ page }) => {
    await signIn(page)

    // The header swaps the "Sign in" link for the account menu.
    const account = page.getByRole('button', { name: 'Account' })
    await expect(account).toBeVisible()

    // The email lives inside the dropdown, so it has to be opened first.
    await account.click()
    await expect(page.getByText(DEMO.email)).toBeVisible()
  })

  test('shows a non-retryable error banner for bad credentials', async ({ page }) => {
    await page.goto('/login')

    await page.getByLabel('Email').fill(DEMO.email)
    await page.getByLabel('Password').fill('completely-wrong')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()

    // `ServiceError.UNAUTHENTICATED` → the "Sign in required" presentation.
    const alert = page.getByRole('alert')
    await expect(alert).toBeVisible()

    // UNAUTHENTICATED is declared non-retryable, so no retry affordance should
    // appear — offering one would just invite the user to fail again.
    await expect(alert.getByRole('button', { name: /try again|retry/i })).toHaveCount(0)
    await expect(page).toHaveURL(/\/login/)
  })

  test('validates client-side before touching the provider', async ({ page }) => {
    await page.goto('/login')

    await page.getByLabel('Email').fill('not-an-email')
    await page.getByLabel('Password').fill('short')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()

    await expect(page.getByText('Enter a valid email address')).toBeVisible()
    await expect(page.getByText('Password must be at least 8 characters')).toBeVisible()
  })

  test('guards the profile page when signed out', async ({ page }) => {
    await page.goto('/profile')

    // `RequireAuth` renders a real ServiceError, not a blank screen.
    await expect(page.getByText('Sign in required')).toBeVisible()
  })

  test('signs out and clears the session', async ({ page }) => {
    await signIn(page)

    await page.getByRole('button', { name: 'Account' }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()

    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()

    // The protected page must go back to its guarded state.
    await page.goto('/profile')
    await expect(page.getByText('Sign in required')).toBeVisible()
  })
})
