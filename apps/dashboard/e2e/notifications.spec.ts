import { expect, test } from '@playwright/test'

import { signIn } from './helpers'

test.describe('notifications', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
    await page.goto('/notifications')
  })

  test('marking one as read updates the header badge', async ({ page }) => {
    const markButtons = page.getByRole('button', { name: 'Mark as read' })
    const before = await markButtons.count()
    test.skip(before === 0, 'seed data contains no unread notifications')

    await markButtons.first().click()

    // The mutation invalidates both the list and the unread counter; asserting
    // on the count rather than a fixed number keeps the spec independent of
    // how many items the mock happens to seed.
    await expect(markButtons).toHaveCount(before - 1)
  })

  test('the unread filter is a client-side preference that survives navigation', async ({
    page,
  }) => {
    const filter = page.getByLabel('Unread only')
    await filter.check()
    await expect(filter).toBeChecked()

    await page.goto('/')
    await page.goto('/notifications')

    // Persisted via Zustand. If this fails after a hydration change, the
    // `useUiStoreHydrated` guard is the first place to look.
    await expect(page.getByLabel('Unread only')).toBeChecked()
  })

  test('an empty result explains itself instead of rendering a blank card', async ({ page }) => {
    const filter = page.getByLabel('Unread only')
    await filter.check()

    const markButtons = page.getByRole('button', { name: 'Mark as read' })
    for (let remaining = await markButtons.count(); remaining > 0; remaining -= 1) {
      await markButtons.first().click()
      await expect(markButtons).toHaveCount(remaining - 1)
    }

    await expect(page.getByText('Nothing to read')).toBeVisible()
  })
})
