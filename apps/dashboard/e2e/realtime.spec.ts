import { expect, test } from '@playwright/test'

import { signIn } from './helpers'

/**
 * The realtime shell.
 *
 * The self-hosted provider reports `capabilities.realtime === true` (Server-Sent
 * Events), so the shell shows the "Live" badge and the feed is pushed rather than
 * polled. The same component degrades to polling on a provider without push; that
 * path is covered by the provider's unit contract suite.
 */
test.describe('realtime capability', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
  })

  test('the shell states which delivery mode is in use', async ({ page }) => {
    const badge = page.getByText('Live', { exact: true })
    await expect(badge).toBeVisible()

    // The opposite label must be absent — showing both would mean the badge is
    // decorative rather than driven by `capabilities.realtime`.
    await expect(page.getByText('Polling', { exact: true })).toHaveCount(0)
  })

  test('metric hints describe the same mode as the badge', async ({ page }) => {
    await expect(page.getByText('pushed in realtime').first()).toBeVisible()
  })

  test('the feed renders regardless of transport', async ({ page }) => {
    // The point of the fallback: an app on a provider without push must still
    // show data. Silent emptiness is the failure mode users cannot diagnose.
    const feed = page.getByRole('list')
    await expect(feed).toBeVisible()
    await expect(feed.getByRole('listitem').first()).toBeVisible()
  })
})
