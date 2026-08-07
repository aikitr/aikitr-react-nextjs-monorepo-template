import { expect, test } from '@playwright/test'

/**
 * The template's headline claim, asserted end to end: the UI feature-detects
 * what the deployment supports instead of hard-coding a feature list.
 *
 * `services.name` is the constant `spring` — there is exactly one adapter.
 */
test.describe('provider awareness', () => {
  test('reports the active provider from the composition root', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { name: 'One frontend. Any backend.' })).toBeVisible()

    // The badge proves the composition root → context → UI path is wired end to end.
    await expect(page.getByText('spring', { exact: true })).toBeVisible()
  })

  test('renders capability badges rather than a hard-coded feature list', async ({ page }) => {
    await page.goto('/')

    // The Spring adapter declares realtime + uploads; the badges are driven by
    // `services.capabilities`, so switching a module off is reflected for free.
    await expect(page.getByText('Realtime')).toBeVisible()
    await expect(page.getByText('File upload')).toBeVisible()
    await expect(page.getByText('Row-level security')).toBeVisible()
    await expect(page.getByText(/^OAuth:/)).toBeVisible()
  })
})

test.describe('internationalisation', () => {
  test('switches locale and keeps the current page', async ({ page }) => {
    await page.goto('/users')

    await page.getByLabel('Language').click()
    await page.getByRole('option', { name: '简体中文' }).click()

    // `localePrefix: 'as-needed'` — the default locale has no prefix, the
    // others do. Crucially we stay on /users instead of bouncing home.
    await expect(page).toHaveURL(/\/zh-CN\/users$/)
    await expect(page.getByRole('link', { name: '首页' })).toBeVisible()
  })

  test('serves the default locale without a prefix', async ({ page }) => {
    await page.goto('/')
    await expect(page).not.toHaveURL(/\/en/)
    await expect(page.getByRole('link', { name: 'Home' })).toBeVisible()
  })

  test('translates the home page content, not just the chrome', async ({ page }) => {
    await page.goto('/zh-CN')
    await expect(page.getByRole('heading', { name: '一套前端，任意后端。' })).toBeVisible()
    await expect(page.getByText('当前 Provider')).toBeVisible()
  })
})
