import { expect, test } from '@playwright/test'

import { DEGRADED, signIn } from './helpers'

/**
 * The degradation contract.
 *
 * Every assertion here runs twice — once with `capabilities.realtime === true`
 * and once with it false (`E2E_DEGRADED=1`). Where behaviour legitimately
 * differs the spec branches on `DEGRADED` and asserts *both* sides, rather
 * than skipping. A capability flag you only ever test in one position is a
 * capability flag you have not tested.
 */
test.describe('realtime capability', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
  })

  test('the shell states which delivery mode is in use', async ({ page }) => {
    const badge = page.getByText(DEGRADED ? 'Polling' : 'Live', { exact: true })
    await expect(badge).toBeVisible()

    // The opposite label must be absent — showing both would mean the badge is
    // decorative rather than driven by `capabilities.realtime`.
    await expect(page.getByText(DEGRADED ? 'Live' : 'Polling', { exact: true })).toHaveCount(0)
  })

  test('metric hints describe the same mode as the badge', async ({ page }) => {
    const expected = DEGRADED ? 'refreshed on an interval' : 'pushed in realtime'
    await expect(page.getByText(expected).first()).toBeVisible()
  })

  test('the feed renders regardless of transport', async ({ page }) => {
    // The point of the fallback: an app on a provider without push must still
    // show data. Silent emptiness is the failure mode users cannot diagnose.
    const feed = page.getByRole('list')
    await expect(feed).toBeVisible()
    await expect(feed.getByRole('listitem').first()).toBeVisible()
  })
})
