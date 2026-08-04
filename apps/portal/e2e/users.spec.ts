import { expect, test } from '@playwright/test'

import { signIn } from './helpers'

/**
 * The users page is the template's proof that pagination and search are pushed
 * to the *provider*, not done in the browser. The mock store holds 25 accounts,
 * so a page size of 10 must never render more than 10 rows.
 */
test.describe('users directory', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
    await page.goto('/users')
  })

  test('renders a server-paginated first page', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible()

    const rows = page.getByRole('row')
    // 10 data rows + 1 header row. If the table were paginating client-side,
    // all 25 would be in the DOM and this assertion would fail.
    await expect(rows).toHaveCount(11)
  })

  test('moves between pages without losing the table', async ({ page }) => {
    const firstRowBefore = page.getByRole('row').nth(1)
    const emailBefore = await firstRowBefore.innerText()

    await page.getByRole('button', { name: /next/i }).click()

    await expect(page.getByRole('row').nth(1)).not.toHaveText(emailBefore)
    await expect(page.getByRole('row')).toHaveCount(11)
  })

  test('searches through the provider and resets to page one', async ({ page }) => {
    // Go to page 2 first, so we can prove the reset actually happens.
    await page.getByRole('button', { name: /next/i }).click()

    await page.getByPlaceholder('Search by name or email').fill('demo@aikitr.dev')

    // Debounced at 300ms, then a round trip to `services.user.list()`.
    await expect(page.getByText('demo@aikitr.dev')).toBeVisible()
    await expect(page.getByRole('row')).toHaveCount(2) // header + one match
  })

  test('shows a purposeful empty state rather than a blank table', async ({ page }) => {
    await page.getByPlaceholder('Search by name or email').fill('zzz-no-such-person')

    await expect(page.getByText('No users found')).toBeVisible()
    await expect(page.getByText('Try a different search term.')).toBeVisible()
  })
})
